import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeDoneSet,
  makePlannedSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  refusalOf,
  TEST_ID,
  TEST_SET_REF as ref,
  testIsoAt,
} from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

// A finish and a set logged elsewhere commute: finishedAt is never before a done set; a set
// logged into a workout in the trash is written there (decisions/commands.md).

const K = COMMAND_KIND;
const clock = fixedClock();
const model = (deletedAt: string | null = null) =>
  createMemoryModel({
    workouts: [makeWorkout({ deletedAt })],
    workout_exercises: [makeWorkoutExercise()],
    sets: [makePlannedSet()],
    user_exercises: [makeUserExercise()],
  });
const log = makeCommand(K.LogSet, {
  ...ref,
  weightKg: 100,
  reps: 10,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg',
  inputValue: 100,
  plannedRestSec: null,
  actualRestSec: null,
  doneAt: testIsoAt(90),
});
const finish = makeCommand(K.FinishWorkout, {
  workoutId: TEST_ID.Workout,
  finishedAt: testIsoAt(60),
  finishKind: 'manual',
});

describe('FinishWorkout and LogSet', () => {
  it.each([
    ['finish first', [finish, log]],
    ['log first', [log, finish]],
  ])('%s: finishedAt is the last doneAt', (_, commands) => {
    const m = model();
    for (const command of commands) expect(m.execute(command, clock).ok).toBe(true);
    expect(m.getWorkout(TEST_ID.Workout)).toMatchObject({
      finishedAt: testIsoAt(90),
      finishKind: 'manual',
    });
  });

  it('a finish after the last set keeps its own time', () => {
    const m = createMemoryModel({
      workouts: [makeWorkout()],
      workout_exercises: [makeWorkoutExercise()],
      sets: [{ ...makeDoneSet(), doneAt: testIsoAt(30) }],
      user_exercises: [makeUserExercise()],
    });
    expect(m.execute(finish, clock).ok).toBe(true);
    expect(m.getWorkout(TEST_ID.Workout)?.finishedAt).toBe(testIsoAt(60));
  });

  it('a set logged into a workout in the trash is written there; it stays in the trash', () => {
    const m = model(testIsoAt(30));
    expect(m.execute(log, clock).ok).toBe(true);
    expect(m.getSet(TEST_ID.Set)?.status).toBe('done');
    expect(m.getWorkout(TEST_ID.Workout)?.deletedAt).toBe(testIsoAt(30));
  });

  it('last write wins on the lifecycle only: a claim does not beat a finish, a reopen does', () => {
    const later = { clientTs: testIsoAt(100) };
    const claimed = model();
    const claim = { workoutId: TEST_ID.Workout, activeDeviceId: TEST_ID.OtherDevice };
    claimed.execute(makeCommand(K.ClaimWorkout, claim, later), clock);
    expect(refusalOf(applyCommand(claimed, finish, clock))).toBeNull();
    const reopened = createMemoryModel({
      workouts: [makeWorkout({ lifecycleTs: testIsoAt(100) })],
      user_exercises: [makeUserExercise()],
    });
    expect(refusalOf(applyCommand(reopened, finish, clock))).toBe(REFUSAL_REASON.WrittenLater);
    const auto = createMemoryModel({
      workouts: [
        makeWorkout({ finishedAt: testIsoAt(50), finishKind: 'auto', lifecycleTs: testIsoAt(50) }),
      ],
      user_exercises: [makeUserExercise()],
    });
    expect(refusalOf(applyCommand(auto, finish, clock))).toBe(REFUSAL_REASON.WorkoutFinished);
    const again = applyCommand(auto, makeCommand(K.FinishWorkout, finish.payload, later), clock);
    expect(again).toMatchObject({ ok: true });
    expect(again.ok && again.inverse).toBeUndefined();
  });
});
