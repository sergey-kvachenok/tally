// Phone A taps "Start new" without done sets (DiscardWorkout of W, StartWorkout of W2 that
// replaces W) and logs a set in W2 while phone B, offline, logs and fixes sets in W
// (decisions/commands.md). In either delivery order no set is lost, the server ends where the
// shared appliers end, W2 is the only active workout and W is history, finished automatically
// at B's last set: brought back by B's LogSet (A first) or closed by A's start (B first).
import type { Command } from '@tally/shared/commands';
import { makeCommand, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { accountTwin, addAccount, runBoth, serverRefusal } from './command-pair';
import { logSetPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { withPayload } from './refusal-base';
import {
  A,
  ACCOUNT,
  B,
  BASE,
  C,
  K,
  PHONE_A,
  S1,
  S2,
  S3,
  S9,
  W,
  W2,
  on,
  phoneB,
  replay,
  restoreOn,
  workouts,
} from './start-new-scenario';

describe.each([
  ['phone A first', true],
  ['phone B first', false],
] as const)('a set logged in a workout the other phone discarded, %s', (_, aFirst) => {
  it('no set is lost, the server matches shared, the new workout is the only active one', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [phoneA, b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      for (const model of [phoneA, b, twin])
        expect(replay(model, BASE).every((r) => r === null)).toBe(true);
      await db.applyCommands(ACCOUNT.userId, BASE);
      const fromB = phoneB(b);
      expect(replay(phoneA, PHONE_A)).toEqual([null, null, null, null]);
      expect(phoneA.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W2);
      expect(replay(b, fromB).every((r) => r === null)).toBe(true);
      for (const batch of aFirst ? [PHONE_A, fromB] : [fromB, PHONE_A]) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
        if (batch === fromB) expect(results.every((r) => serverRefusal(r) === null)).toBe(true);
        const discard = aFirst ? null : 'workout_has_done_sets';
        if (batch === PHONE_A)
          expect(results.map(serverRefusal)).toEqual([discard, null, null, null]);
      }
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      const sets = await db.admin<{ id: string; status: string; reps: number }>(
        'select id, status, reps from public.sets order by id',
      );
      expect(sets.map((row) => [row.id, row.status, row.reps])).toEqual([
        [S1, 'done', 4],
        [S2, 'done', 5],
        [S3, 'done', 5],
        [S9, 'done', 5],
      ]);
      const rows = await workouts(db);
      expect(rows.filter((row) => row.finished_at === null).map((row) => row.id)).toEqual([W2]);
      const old = rows.find((row) => row.id === W);
      expect(old?.finish_kind).toBe('auto');
      expect(old?.finished_at?.toISOString()).toBe(testIsoAt(212));
    } finally {
      await db.close();
    }
  });
});

describe('the narrow rule for a workout brought back', () => {
  it('EditSet alone, the other phone, a set done before the start, no workout: same refusals', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      replay(b, BASE);
      const [log1] = phoneB(b) as [Command];
      const restore = restoreOn(b, S1);
      const edit = makeCommand(
        K.EditSet,
        { setId: S1, workoutExerciseId: C, reps: 4, restore },
        on(B, 205),
      );
      const log = (doneAt: number, n: number, device = B) =>
        makeCommand(
          K.LogSet,
          {
            ...logSetPayload(S2, testIsoAt(doneAt)),
            workoutExerciseId: C,
            restore: restoreOn(b, S2),
          },
          on(device, n),
        );
      // EditSet first (W is gone), S2 done before W started, S1 brings W back, then A logs S2.
      const script = [...BASE, ...PHONE_A, edit, log(50, 206), log1, log(215, 215, A)];
      const { results } = await db.applyCommands(ACCOUNT.userId, script);
      const refusals = replay(twin, script);
      expect(results.map(serverRefusal)).toEqual(refusals);
      expect(refusals.slice(-4)).toEqual([
        'workout_not_found',
        'finish_before_start',
        null,
        'workout_finished',
      ]);
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      const { workout, ...withoutWorkout } = restoreOn(b, S3);
      expect(workout.startedAt).toBe(testIsoAt(100));
      const bare = withPayload(
        { ...log1, ...on(B, 216) },
        { ...log1.payload, restore: withoutWorkout },
      );
      const { memory, server } = await runBoth(db, twin, bare);
      expect([memory, serverRefusal(server)]).toEqual(['invalid_payload', 'invalid_payload']);
    } finally {
      await db.close();
    }
  });
});
