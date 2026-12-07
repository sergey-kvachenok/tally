// Phone A taps "Start new" without done sets (DiscardWorkout of W, StartWorkout of W2) while
// phone B, offline, logs and fixes sets in W (decisions/commands.md). In either delivery order
// B's sets survive, the server ends where the shared appliers end and exactly one workout is
// active: A's W2 when A came first (W returns finished automatically), W when B came first
// (the discard and the new start are refused, A repairs from the server).
import { COMMAND_KIND, type Command, lostSetOf } from '@tally/shared/commands';
import {
  type MemoryModel,
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import {
  type Account,
  CLOCK,
  accountTwin,
  addAccount,
  at,
  runBoth,
  serverRefusal,
} from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { withPayload } from './refusal-base';

const K = COMMAND_KIND;
const [A, B] = [TEST_ID.Device, TEST_ID.OtherDevice];
const ACCOUNT: Account = { userId: TEST_ID.User, deviceIds: [A, B], exerciseId: TEST_ID.Exercise };
const [W, W2] = [TEST_ID.Workout, testUuid(11)];
const [C, D] = [TEST_ID.Card, testUuid(26)];
const [S1, S2, S3] = [141, 142, 143].map(testUuid) as [string, string, string];
const on = (device: string, n: number) => ({ ...at(n), deviceId: device });

const BASE: Command[] = [
  makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), on(A, 100)),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C, 0, {
      sets: [makeCardSet({ id: S1 }), makeCardSet({ id: S2, setNo: 2 })],
    }),
    on(A, 101),
  ),
  makeCommand(
    K.AddExercise,
    addExercisePayload(D, 1, { sets: [makeCardSet({ id: S3 })] }),
    on(A, 102),
  ),
];

/** Phone A, offline: "Start new". */
const PHONE_A: Command[] = [
  makeCommand(K.DiscardWorkout, { workoutId: W }, on(A, 200)),
  makeCommand(K.StartWorkout, startWorkoutPayload(W2, testIsoAt(201)), on(A, 201)),
];

const restoreOn = (b: MemoryModel, setId: string) => {
  const restore = lostSetOf(b, setId);
  if (restore === null) throw new Error('phone B has every set');
  return restore;
};

/** Phone B, offline: logs S1, S2 and S3, then fixes S1, each carrying its restore. */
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
    log(S2, C, 211),
    log(S3, D, 212),
    makeCommand(
      K.EditSet,
      { setId: S1, workoutExerciseId: C, reps: 4, restore: restoreOn(b, S1) },
      on(B, 213),
    ),
  ];
};

const replay = (model: MemoryModel, commands: readonly Command[]): (string | null)[] =>
  commands.map((command) => {
    const result = model.execute(command, CLOCK);
    return result.ok ? null : result.refusal;
  });

const workouts = (db: SchemaDb) =>
  db.admin<{ id: string; finished_at: Date | null; finish_kind: string | null }>(
    'select id, finished_at, finish_kind from public.workouts where deleted_at is null order by id',
  );

describe.each([
  ['phone A first', true],
  ['phone B first', false],
] as const)('a set logged in a workout the other phone discarded, %s', (_, aFirst) => {
  it('B keeps its sets, the server matches shared, one workout is active', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [phoneA, b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      for (const model of [phoneA, b, twin])
        expect(replay(model, BASE).every((r) => r === null)).toBe(true);
      await db.applyCommands(ACCOUNT.userId, BASE);
      const fromB = phoneB(b);
      expect(replay(phoneA, PHONE_A)).toEqual([null, null]);
      expect(phoneA.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W2);
      expect(replay(b, fromB).every((r) => r === null)).toBe(true);
      for (const batch of aFirst ? [PHONE_A, fromB] : [fromB, PHONE_A]) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
        if (batch === fromB) expect(results.every((r) => serverRefusal(r) === null)).toBe(true);
      }
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      const sets = await db.admin<{ id: string; status: string; reps: number }>(
        'select id, status, reps from public.sets order by id',
      );
      expect(sets.map((row) => [row.id, row.status, row.reps])).toEqual([
        [S1, 'done', 4],
        [S2, 'done', 5],
        [S3, 'done', 5],
      ]);
      const rows = await workouts(db);
      expect(rows.filter((row) => row.finished_at === null).map((row) => row.id)).toEqual([
        aFirst ? W2 : W,
      ]);
      if (aFirst) {
        const back = rows.find((row) => row.id === W);
        expect(back?.finish_kind).toBe('auto');
        expect(back?.finished_at?.toISOString()).toBe(testIsoAt(212));
      }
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
