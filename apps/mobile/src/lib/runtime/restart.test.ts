import catalogSource from '@tally/shared/catalog.json';
import { COMMAND_KIND } from '@tally/shared/commands';
import { chosenOwnStep, newSet, weightIn } from '@tally/shared/exercise';
import { namedExerciseOf } from '@tally/shared/model';
import { NO_PAST_TIMES, startSets } from '@tally/shared/workout';
import {
  DEADLIFT,
  makeExerciseForm,
  TEST_DAY,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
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
  run({
    kind: COMMAND_KIND.StartWorkout,
    payload: { id: workoutId, startedAt: testIsoAt(0), localDay: TEST_DAY },
  });
  run({
    kind: COMMAND_KIND.AddWorkoutExercise,
    payload: {
      id: PRESS,
      workoutId,
      ...namedExerciseOf(OWN, true),
      sets: [
        ...startSets({ past: NO_PAST_TIMES, library: readOwnSets(state(), OWN) }, () => PRESS_SET),
      ],
    },
  });
  const library = readCatalogEditSets(state(), DEADLIFT.slug);
  run({
    kind: COMMAND_KIND.AddWorkoutExercise,
    payload: {
      id: PULL,
      workoutId,
      ...namedExerciseOf(DEADLIFT.slug, false),
      sets: [...startSets({ past: NO_PAST_TIMES, library }, () => PULL_SET)],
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
  it('runs on after a restart, with its cards, its numbers and what is done; its next set is done', () => {
    const again = expectKept(beginWorkout(), {
      runningWorkout: {
        id: TEST_ID.Workout,
        state: 'running',
        startedAt: testIsoAt(0),
        finishedAt: null,
      },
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

  it('keeps a corrected set done since the same time, a set more, one less, and its weight step', () => {
    const app = beginWorkout();
    const [second, third] = [testUuid(222), testUuid(223)];
    for (const id of [second, third]) {
      app.run({ kind: COMMAND_KIND.AddWorkoutSet, payload: { id, workoutExerciseId: PRESS } });
    }
    app.run({ kind: COMMAND_KIND.EditWorkoutSet, payload: { id: PRESS_SET, reps: 7 } });
    app.run({ kind: COMMAND_KIND.DeleteWorkoutSet, payload: { id: second } });
    app.run({
      kind: COMMAND_KIND.ChangeWorkoutWeightStep,
      payload: { id: PRESS, change: chosenOwnStep(7.5) },
    });
    const again = expectKept(app, {
      workoutSetIds: { [PRESS]: [PRESS_SET, third] },
      workoutSets: {
        [PRESS_SET]: { reps: 7, doneAt: testIsoAt(90), position: 0 },
        // The numbers of the last set when it was added.
        [third]: { weight: 60, reps: 8, doneAt: null, position: 1 },
      },
      workoutExercises: {
        [PRESS]: { ownWeightStep: 7.5, usesOwnWeightStep: true },
        [PULL]: { ownWeightStep: null, usesOwnWeightStep: false },
      },
    });
    expect(again.state().exercises[OWN]?.ownWeightStep).toBeNull();
  });

  it('has a deleted set back by «Отменить», done as it was', () => {
    const app = beginWorkout();
    app.run({
      kind: COMMAND_KIND.AddWorkoutSet,
      payload: { id: testUuid(222), workoutExerciseId: PRESS },
    });
    expectUndone(app, () =>
      app.run({ kind: COMMAND_KIND.DeleteWorkoutSet, payload: { id: PRESS_SET } }),
    );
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
