// The "Start new" scenario of two phones (decisions/commands.md): phone A discards W and
// starts W2 that replaces it, phone B logs and fixes sets in W offline. Shared by the
// convergence suites of the discarded workout and of "Start new".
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

import { type Account, CLOCK, at } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import type { SchemaDb } from './harness';

export const K = COMMAND_KIND;
export const [A, B] = [TEST_ID.Device, TEST_ID.OtherDevice];
export const ACCOUNT: Account = {
  userId: TEST_ID.User,
  deviceIds: [A, B],
  exerciseId: TEST_ID.Exercise,
};
export const [W, W2] = [TEST_ID.Workout, testUuid(11)];
export const [C, D, C2] = [TEST_ID.Card, testUuid(26), testUuid(27)];
export const [S1, S2, S3, S9] = [141, 142, 143, 149].map(testUuid) as [
  string,
  string,
  string,
  string,
];
export const on = (device: string, n: number) => ({ ...at(n), deviceId: device });

export const BASE: Command[] = [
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

/** Phone A, offline: "Start new", then a set in the new workout. */
export const PHONE_A: Command[] = [
  makeCommand(K.DiscardWorkout, { workoutId: W }, on(A, 200)),
  makeCommand(
    K.StartWorkout,
    { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
    on(A, 201),
  ),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C2, 0, { workoutId: W2, sets: [makeCardSet({ id: S9 })] }),
    on(A, 202),
  ),
  makeCommand(
    K.LogSet,
    { ...logSetPayload(S9, testIsoAt(203)), workoutExerciseId: C2 },
    on(A, 203),
  ),
];

export const restoreOn = (b: MemoryModel, setId: string) => {
  const restore = lostSetOf(b, setId);
  if (restore === null) throw new Error('phone B has every set');
  return restore;
};

/** Phone B, offline: logs S1, S2 and S3, then fixes S1, each carrying its restore. */
export const phoneB = (b: MemoryModel): Command[] => {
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

export const replay = (model: MemoryModel, commands: readonly Command[]): (string | null)[] =>
  commands.map((command) => {
    const result = model.execute(command, CLOCK);
    return result.ok ? null : result.refusal;
  });

export const workouts = (db: SchemaDb) =>
  db.admin<{ id: string; finished_at: Date | null; finish_kind: string | null }>(
    'select id, finished_at, finish_kind from public.workouts where deleted_at is null order by id',
  );
