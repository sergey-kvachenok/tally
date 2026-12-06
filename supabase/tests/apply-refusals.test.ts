// Refusal parity: every SQL apply_<kind> refuses exactly where the shared applier refuses,
// with the same code, and a refused command changes nothing on either side.
import { COMMAND_KIND } from '@tally/shared/commands';
import { TEST_ID, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  setRef,
  startWorkoutPayload,
} from './command-payloads';
import {
  BASE_ID,
  type Case,
  PENDING_STATE,
  type RefusalBase,
  createRefusalBase,
  expectBaseUnchanged,
  runCase,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const {
  Workout: W,
  FinishedWorkout: WF,
  FinishedCard: CF,
  PendingSet: P,
  DoneSet: D,
  FinishedSet: SF,
  Unknown: UNKNOWN,
} = BASE_ID;

/** Command numbers (and clientTs seconds) of each case table. */
const STEP_BASE = { Lifecycle: 500, Sets: 600 } as const;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBase();
});
afterAll(() => base.db.close());

const LIFECYCLE: Case[] = [
  [
    'StartWorkout with a taken id',
    (n) => c(K.StartWorkout, startWorkoutPayload(W, testIsoAt(n)), at(n)),
    'workout_exists',
  ],
  [
    'StartWorkout while one runs',
    (n) => c(K.StartWorkout, startWorkoutPayload(UNKNOWN, testIsoAt(n)), at(n)),
    'active_workout_exists',
  ],
  [
    'DiscardWorkout of an unknown workout',
    (n) => c(K.DiscardWorkout, { workoutId: UNKNOWN }, at(n)),
    'workout_not_found',
  ],
  [
    'DiscardWorkout of a finished workout',
    (n) => c(K.DiscardWorkout, { workoutId: WF }, at(n)),
    'workout_finished',
  ],
  [
    'DiscardWorkout with a done set',
    (n) => c(K.DiscardWorkout, { workoutId: W }, at(n)),
    'workout_has_done_sets',
  ],
  [
    'ClaimWorkout of a finished workout',
    (n) => c(K.ClaimWorkout, { workoutId: WF, activeDeviceId: TEST_ID.Device }, at(n)),
    'workout_finished',
  ],
  [
    'FinishWorkout before its start',
    (n) => c(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(50)), at(n)),
    'finish_before_start',
  ],
  [
    'FinishWorkout twice',
    (n) => c(K.FinishWorkout, finishWorkoutPayload(WF, testIsoAt(n)), at(n)),
    'workout_finished',
  ],
  [
    'ReopenWorkout of a running workout',
    (n) => c(K.ReopenWorkout, { workoutId: W }, at(n)),
    'workout_not_finished',
  ],
  [
    'ReopenWorkout while another runs',
    (n) => c(K.ReopenWorkout, { workoutId: WF }, at(n)),
    'active_workout_exists',
  ],
  [
    'ReopenWorkout of an unknown workout',
    (n) => c(K.ReopenWorkout, { workoutId: UNKNOWN }, at(n)),
    'workout_not_found',
  ],
];

const SETS: Case[] = [
  [
    'LogSet of an unknown set',
    (n) => c(K.LogSet, logSetPayload(UNKNOWN, testIsoAt(n)), at(n)),
    'set_not_found',
  ],
  [
    'LogSet on the wrong card',
    (n) => c(K.LogSet, { ...logSetPayload(P, testIsoAt(n)), workoutExerciseId: CF }, at(n)),
    'set_exercise_mismatch',
  ],
  [
    'LogSet of a done set',
    (n) => c(K.LogSet, logSetPayload(D, testIsoAt(n)), at(n)),
    'set_already_done',
  ],
  [
    'LogSet in a finished workout',
    (n) => c(K.LogSet, { ...logSetPayload(SF, testIsoAt(n)), workoutExerciseId: CF }, at(n)),
    'workout_finished',
  ],
  [
    'LogSet done before its start',
    (n) => c(K.LogSet, logSetPayload(P, testIsoAt(135)), at(n)),
    'set_start_after_done',
  ],
  [
    'UnlogSet of a pending set',
    (n) => c(K.UnlogSet, { ...setRef(P), restore: PENDING_STATE }, at(n)),
    'set_not_done',
  ],
  [
    'EditSet of an unknown set',
    (n) => c(K.EditSet, { ...setRef(UNKNOWN), reps: 3 }, at(n)),
    'set_not_found',
  ],
  [
    'StartSet after the set was done',
    (n) => c(K.StartSet, { ...setRef(D), startedAt: testIsoAt(200) }, at(n)),
    'set_start_after_done',
  ],
  [
    'StartSet in a finished workout',
    (n) => c(K.StartSet, { ...setRef(SF, CF), startedAt: testIsoAt(105) }, at(n)),
    'workout_finished',
  ],
  [
    'AddSet on an unknown card',
    (n) => c(K.AddSet, addSetPayload(UNKNOWN, 5, testUuid(98)), at(n)),
    'workout_exercise_not_found',
  ],
  ['AddSet with a taken id', (n) => c(K.AddSet, addSetPayload(P, 5), at(n)), 'set_exists'],
  [
    'AddSet with a taken number',
    (n) => c(K.AddSet, addSetPayload(UNKNOWN, 1), at(n)),
    'set_no_taken',
  ],
  [
    'RestoreSet of a set that exists',
    (n) => c(K.RestoreSet, { set: base.a.getSet(P)! }, at(n)),
    'set_exists',
  ],
  [
    'DeleteSet on the wrong card',
    (n) => c(K.DeleteSet, setRef(P, CF), at(n)),
    'set_exercise_mismatch',
  ],
];

describe('refusal parity: workout lifecycle', () => {
  it.each(LIFECYCLE.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(base, base.a, make(STEP_BASE.Lifecycle + i))).toEqual({
      memory: code,
      server: code,
    });
  });
});

describe('refusal parity: sets', () => {
  it.each(SETS.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(base, base.a, make(STEP_BASE.Sets + i))).toEqual({
      memory: code,
      server: code,
    });
  });
});

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
