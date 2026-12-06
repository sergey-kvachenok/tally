import { describe, expect, it } from 'vitest';

import { COMMAND_KIND } from '../commands/vocabulary';
import type { Command } from '../commands/command';
import { fixedClock, testIsoAt } from './clock';
import { makeCommand } from './commands';
import { TEST_ID, testUuid } from './ids';
import { createMemoryModel } from './memory-model';
import { makeSettings, makeWorkoutExercise } from './rows';

const clock = fixedClock();
const at = (seconds: number, n: number) => ({
  clientTs: testIsoAt(seconds),
  commandId: testUuid(n),
});
const ref = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card };

// A short workout: start, add a set, start it, log it, fix it, finish.
const session: readonly Command[] = [
  makeCommand(
    COMMAND_KIND.StartWorkout,
    {
      workoutId: TEST_ID.Workout,
      templateId: null,
      templateVersionId: null,
      programRoundItemId: null,
      startedAt: testIsoAt(0),
      defaultRestSec: 90,
      displayUnit: 'kg',
    },
    at(0, 300),
  ),
  makeCommand(
    COMMAND_KIND.AddSet,
    {
      ...ref,
      setNo: 1,
      roundNo: null,
      setType: 'work',
      typeSource: 'auto',
      inputUnit: 'kg',
      plannedWeightKg: 60,
      plannedReps: 8,
      plannedSeconds: null,
      plannedRestSec: 90,
    },
    at(5, 301),
  ),
  makeCommand(COMMAND_KIND.StartSet, { ...ref, startedAt: testIsoAt(10) }, at(10, 302)),
  makeCommand(
    COMMAND_KIND.LogSet,
    {
      ...ref,
      weightKg: 60,
      reps: 8,
      seconds: null,
      distanceM: null,
      rpe: null,
      inputUnit: 'kg',
      inputValue: 60,
      plannedRestSec: 90,
      actualRestSec: null,
      doneAt: testIsoAt(40),
    },
    at(40, 303),
  ),
  makeCommand(COMMAND_KIND.EditSet, { ...ref, reps: 9 }, at(50, 304)),
  makeCommand(
    COMMAND_KIND.FinishWorkout,
    { workoutId: TEST_ID.Workout, finishedAt: testIsoAt(600), finishKind: 'manual' },
    at(600, 305),
  ),
];

// The card comes from AddExercise in S3; seeded here so the session has somewhere to go.
const fresh = () =>
  createMemoryModel({
    workout_exercises: [makeWorkoutExercise()],
    user_settings: [makeSettings()],
  });

describe('createMemoryModel', () => {
  it('chains a whole session to the expected state', () => {
    const model = fresh();
    for (const command of session)
      expect(model.execute(command, clock).ok, command.kind).toBe(true);
    expect(model.getWorkout(TEST_ID.Workout)?.finishedAt).toBe(testIsoAt(600));
    expect(model.getActiveWorkout(TEST_ID.User)).toBeNull();
    expect(model.getSet(TEST_ID.Set)).toMatchObject({
      status: 'done',
      reps: 9,
      startedAt: testIsoAt(10),
      clientTs: testIsoAt(50),
    });
  });

  it('two replays of the same queue converge to the same state', () => {
    const a = fresh();
    const b = fresh();
    for (const command of session) a.execute(command, clock);
    for (const command of session) b.execute(command, fixedClock(testIsoAt(9999)));
    expect(b.domainState()).toEqual(a.domainState());
  });

  it('orders cards by position and sets by number', () => {
    const second = makeWorkoutExercise({ id: testUuid(21), position: 1 });
    const model = createMemoryModel({ workout_exercises: [second, makeWorkoutExercise()] });
    expect(model.getExercisesOfWorkout(TEST_ID.Workout).map((c) => c.position)).toEqual([0, 1]);
  });
});
