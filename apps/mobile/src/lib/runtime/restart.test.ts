import catalogSource from '@tally/shared/catalog.json';
import { COMMAND_KIND } from '@tally/shared/commands';
import { newSet, weightIn } from '@tally/shared/exercise';
import { cardExerciseOf, startSets } from '@tally/shared/workout';
import { DEADLIFT, makeExerciseForm, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storedCatalog } from '../db/testing/stored-catalog';
import { readCatalogEditSets, readOwnSets } from '../store/selectors';
import { expectKept, expectUndone } from './testing/expect-kept';
import { type StartedApp, startApp } from './testing/start-app';

// The running workout and the catalog after the app was killed and started again. What a feature
// makes with a builder of its own is beside it: features/library/lib/groups-restart.test.ts,
// features/exercise/lib/exercise-restart.test.ts. The commands by themselves:
// packages/shared/src/commands/apply.

const OWN = TEST_ID.Exercise;
const [PRESS, PULL] = [testUuid(210), testUuid(211)];
const [PRESS_SET, PULL_SET] = [testUuid(220), testUuid(221)];

/** The own exercise with its set done, then one of the catalog with its numbers written. */
const beginWorkout = (): StartedApp => {
  const app = startApp();
  const { run, state } = app;
  const workoutId = TEST_ID.Workout;
  const sets = [{ ...newSet(testUuid(170)), ...weightIn(60, 'kg'), reps: 8 }];
  run({ kind: COMMAND_KIND.CreateExercise, payload: makeExerciseForm({ sets }) });
  run({ kind: COMMAND_KIND.StartWorkout, payload: { id: workoutId, startedAt: testIsoAt(0) } });
  run({
    kind: COMMAND_KIND.AddWorkoutExercise,
    payload: {
      id: PRESS,
      workoutId,
      ...cardExerciseOf(OWN, true),
      sets: [...startSets({ library: readOwnSets(state(), OWN) }, () => PRESS_SET)],
    },
  });
  const library = readCatalogEditSets(state(), DEADLIFT.slug);
  run({
    kind: COMMAND_KIND.AddWorkoutExercise,
    payload: {
      id: PULL,
      workoutId,
      ...cardExerciseOf(DEADLIFT.slug, false),
      sets: [...startSets({ library }, () => PULL_SET)],
    },
  });
  run({
    kind: COMMAND_KIND.EditWorkoutSet,
    payload: { id: PULL_SET, weight: 100, reps: 5 },
  });
  run({
    kind: COMMAND_KIND.CompleteWorkoutSet,
    payload: { id: PRESS_SET, doneAt: testIsoAt(90) },
  });
  return app;
};

describe('a running workout', () => {
  it('is these rows: started, two exercises added, a number changed, a set done', () => {
    const rows = beginWorkout().rows();
    const userId = testUuid(501);
    const card = {
      userId,
      workoutId: TEST_ID.Workout,
      type: 'weight_reps',
      recordsDistance: false,
      recordsTime: false,
      recordsReps: false,
      weightUnit: 'kg',
      distanceUnit: 'km',
      weightStep: 2.5,
      ownWeightStep: null,
      usesOwnWeightStep: false,
    };
    const set = { userId, position: 0, timeSec: null, distance: null };
    expect(rows.workouts).toEqual([
      { id: TEST_ID.Workout, userId, startedAt: '2026-01-05T10:00:00.000Z', finishedAt: null },
    ]);
    expect(rows.workout_exercises).toEqual([
      { ...card, id: PRESS, position: 0, exerciseSlug: null, exerciseId: OWN },
      { ...card, id: PULL, position: 1, exerciseSlug: 'deadlift', exerciseId: null },
    ]);
    expect(rows.workout_sets).toEqual([
      {
        ...set,
        id: PRESS_SET,
        workoutExerciseId: PRESS,
        weight: 60,
        reps: 8,
        doneAt: '2026-01-05T10:01:30.000Z',
      },
      { ...set, id: PULL_SET, workoutExerciseId: PULL, weight: 100, reps: 5, doneAt: null },
    ]);
  });

  it('runs on after a restart, with its cards, its numbers and what is done; its next set is done', () => {
    const again = expectKept(beginWorkout(), {
      workouts: { [TEST_ID.Workout]: { startedAt: testIsoAt(0), finishedAt: null } },
      workoutExerciseIds: { [TEST_ID.Workout]: [PRESS, PULL] },
      workoutSets: {
        [PRESS_SET]: { weight: 60, reps: 8, doneAt: testIsoAt(90) },
        [PULL_SET]: { weight: 100, reps: 5, doneAt: null },
      },
    });
    again.run({
      kind: COMMAND_KIND.CompleteWorkoutSet,
      payload: { id: PULL_SET, doneAt: testIsoAt(200) },
    });
    expect(again.state()).toMatchObject({
      workoutSets: {
        [PRESS_SET]: { doneAt: testIsoAt(90) },
        [PULL_SET]: { doneAt: testIsoAt(200) },
      },
    });
  });

  it('has an exercise deleted with it back by «Отменить»', () => {
    const app = beginWorkout();
    expectUndone(app, () => app.run({ kind: COMMAND_KIND.DeleteExercise, payload: { id: OWN } }));
  });
});

it('the catalog is whole after a first launch', () => {
  const { db } = startApp(catalogSource);
  const stored = storedCatalog(db);
  const slugs = catalogSource.exercises.map(({ slug }) => slug);
  expect(Object.keys(stored).sort()).toEqual(slugs.sort());
  expect(stored.running).toEqual({
    version: catalogSource.catalogVersion,
    isRetired: false,
    ru: 'Бег',
    synonyms: ['jogging', 'treadmill', 'bieg', 'bieżnia', 'беговая дорожка'],
  });
});
