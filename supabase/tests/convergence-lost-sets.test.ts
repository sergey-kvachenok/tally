// Phone A removes a card, replaces another in the running workout and deletes a set while
// phone B, offline, logs and fixes sets on them (decisions/commands.md): in either delivery
// order every set B logged or fixed survives, the server ends where the shared appliers end,
// cards stay at 0..n-1, and only A's deletes may be refused (A repairs from the server).
import { COMMAND_KIND, type Command, lostSetOf } from '@tally/shared/commands';
import {
  type MemoryModel,
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  replacementCard,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { type Account, CLOCK, accountTwin, addAccount, at, serverRefusal } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const [A, B] = [TEST_ID.Device, TEST_ID.OtherDevice];
const ACCOUNT: Account = { userId: TEST_ID.User, deviceIds: [A, B], exerciseId: TEST_ID.Exercise };
const W = TEST_ID.Workout;
const [C, D, R, Y] = [TEST_ID.Card, testUuid(26), testUuid(27), testUuid(28)];
const OTHER = testUuid(35);
const [S1, S2, S3, S4, S5] = [141, 142, 143, 144, 145].map(testUuid) as [
  string,
  string,
  string,
  string,
  string,
];
const on = (device: string, n: number) => ({ ...at(n), deviceId: device });
const sets = (...ids: string[]) => ids.map((id, i) => makeCardSet({ id, setNo: i + 1 }));

const BASE: Command[] = [
  makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), on(A, 100)),
  makeCommand(K.UpsertExercise, upsertExercisePayload(OTHER), on(A, 101)),
  makeCommand(K.AddExercise, addExercisePayload(C, 0, { sets: sets(S1, S2, S3) }), on(A, 102)),
  makeCommand(K.AddExercise, addExercisePayload(D, 1, { sets: sets(S4) }), on(A, 103)),
  makeCommand(K.AddExercise, addExercisePayload(R, 2, { sets: sets(S5) }), on(A, 104)),
];

/** Phone A, offline: removes C, replaces R by a card of OTHER, deletes S4. */
const PHONE_A: Command[] = [
  makeCommand(K.RemoveExercise, { workoutExerciseId: C }, on(A, 200)),
  makeCommand(
    K.ReplaceExercise,
    { workoutExerciseId: R, card: replacementCard(Y, OTHER) },
    on(A, 201),
  ),
  makeCommand(K.DeleteSet, { setId: S4, workoutExerciseId: D }, on(A, 202)),
];

/** Phone B, offline and later: logs S1, S5 and S4, fixes S2, each carrying its restore. */
const restoreOn = (b: MemoryModel, setId: string) => {
  const restore = lostSetOf(b, setId);
  if (restore === null) throw new Error('phone B has every set');
  return restore;
};

const phoneB = (b: MemoryModel): Command[] => {
  const log = (setId: string, card: string, n: number) =>
    makeCommand(
      K.LogSet,
      {
        ...logSetPayload(setId, testIsoAt(n)),
        workoutExerciseId: card,
        restore: restoreOn(b, setId),
      },
      on(B, n),
    );
  return [
    log(S1, C, 210),
    makeCommand(
      K.EditSet,
      { setId: S2, workoutExerciseId: C, reps: 4, restore: restoreOn(b, S2) },
      on(B, 211),
    ),
    log(S5, R, 212),
    log(S4, D, 213),
  ];
};

const replay = (model: MemoryModel, commands: readonly Command[]): (string | null)[] =>
  commands.map((command) => {
    const result = model.execute(command, CLOCK);
    return result.ok ? null : result.refusal;
  });

describe.each([
  ['phone A first', true],
  ['phone B first', false],
] as const)('a set logged on one phone while the other removes it, %s', (_, aFirst) => {
  it('every logged or fixed set survives; only the deletes may be refused', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [phoneA, b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      for (const model of [phoneA, b, twin])
        expect(replay(model, BASE).every((r) => r === null)).toBe(true);
      await db.applyCommands(ACCOUNT.userId, BASE);
      const fromB = phoneB(b);
      expect(replay(phoneA, PHONE_A).every((r) => r === null)).toBe(true);
      expect(replay(b, fromB).every((r) => r === null)).toBe(true);
      for (const batch of aFirst ? [PHONE_A, fromB] : [fromB, PHONE_A]) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
        const fromPhoneB = batch === fromB;
        if (fromPhoneB) expect(results.every((r) => serverRefusal(r) === null)).toBe(true);
      }
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      const kept = await db.admin<{ id: string; status: string; reps: number }>(
        'select id, status, reps from public.sets where id = any ($1) order by id',
        [[S1, S2, S4, S5]],
      );
      expect(kept.map((row) => [row.id, row.status])).toEqual([
        [S1, 'done'],
        [S2, 'pending'],
        [S4, 'done'],
        [S5, 'done'],
      ]);
      const cards = await db.admin<{ id: string; position: number }>(
        'select id, position from public.workout_exercises where workout_id = $1 order by position, id',
        [W],
      );
      expect(cards.map((row) => row.position)).toEqual(cards.map((__, i) => i));
      expect(cards.map((row) => row.id).slice(0, 2)).toEqual([C, D]);
    } finally {
      await db.close();
    }
  });
});
