import { TABLE_NAME, WORKOUT_STATE } from '@tally/shared/model';
import {
  makeCatalog,
  makeExercise,
  makeHistory,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  SQUAT,
  TEST_ID,
} from '@tally/shared/testing';
import { expect, it } from 'vitest';

import { storeShippedCatalog } from './catalog-store';
import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { plansOf } from './testing/plans-of';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

// What a running workout asks of a phone with a long history: every row is found by an index, so neither
// the history nor a table is walked through.

const WORKOUTS = 1_000;

const openWithHistory = () => {
  const db = openMigratedNodeDb();
  storeShippedCatalog(db, makeCatalog(1, SQUAT));
  const past = Array.from({ length: WORKOUTS }, () => ({
    cards: [
      { key: SQUAT.slug, sets: [{ weight: 100, reps: 5 }] },
      { key: TEST_ID.Exercise, isOwn: true, sets: [{ weight: 50, reps: 8 }] },
    ],
  }));
  const running = {
    [TABLE_NAME.Exercises]: [makeExercise()],
    [TABLE_NAME.Workouts]: [makeWorkout()],
    [TABLE_NAME.WorkoutExercises]: [makeWorkoutExercise()],
    [TABLE_NAME.WorkoutSets]: [makeWorkoutSet()],
  };
  for (const seed of [running, makeHistory(past)]) writeRowChanges(db, seedChanges(seed));
  return db;
};

/** The steps that find rows; the others put together what was found. */
const found = (plan: readonly string[] | undefined) =>
  plan?.filter((step) => /^(SCAN|SEARCH)/.test(step));

/** A card of the exercise of a key, of either kind. */
const BY_EXERCISE = [
  'SEARCH workout_exercises USING INDEX workout_exercises_exercise_slug_idx (exercise_slug=?)',
  'SEARCH workout_exercises USING INDEX workout_exercises_exercise_id_idx (exercise_id=?)',
];

it('every row is found by an index', () => {
  const db = openWithHistory();
  const [workout, cards, sets, own, catalog, ofOwn, ofCatalog] = plansOf(db, (watched) => {
    const model = createSqliteReadModel(watched);
    expect(model.getRunningWorkout()?.state).toBe(WORKOUT_STATE.Running);
    expect(model.getWorkoutExercises(TEST_ID.Workout)).toHaveLength(1);
    expect(model.getWorkoutSets([TEST_ID.WorkoutExercise])).toHaveLength(1);
    expect(model.countFinishedWorkouts(TEST_ID.Exercise)).toBe(WORKOUTS);
    expect(model.countFinishedWorkouts(SQUAT.slug)).toBe(WORKOUTS);
    expect(model.getPastSets(TEST_ID.Exercise)).toHaveLength(WORKOUTS);
    expect(model.getPastSets(SQUAT.slug)).toHaveLength(WORKOUTS);
  });
  expect(workout).toEqual(['SCAN workouts USING INDEX workouts_active_idx']);
  expect(cards).toEqual([
    'SEARCH workout_exercises USING INDEX workout_exercises_workout_id_idx (workout_id=?)',
  ]);
  expect(sets).toEqual([
    'SEARCH workout_sets USING INDEX workout_sets_workout_exercise_id_idx (workout_exercise_id=?)',
  ]);
  expect(found(own)).toEqual([
    ...BY_EXERCISE,
    expect.stringMatching(/^SEARCH workouts .*INDEX sqlite_autoindex_workouts_1 \(id=\?\)$/),
  ]);
  expect(catalog).toEqual(own);
  // The entry of an exercise: its cards, then the workout and the sets of each.
  expect(
    found(ofOwn)?.map((step) => step.replace(/^SEARCH (\w+) .*(INDEX \w+).*$/, '$1: $2')),
  ).toEqual([
    'card: INDEX workout_exercises_exercise_slug_idx',
    'card: INDEX workout_exercises_exercise_id_idx',
    'workout: INDEX sqlite_autoindex_workouts_1',
    'set: INDEX workout_sets_workout_exercise_id_idx',
  ]);
  expect(ofCatalog).toEqual(ofOwn);
});
