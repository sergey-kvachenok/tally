import { TABLE_NAME } from '@tally/shared/model';
import { makeWorkoutExercise, makeWorkoutSet, TEST_NOW, testUuid } from '@tally/shared/testing';

import type { AppHarness } from './app-harness';

// Tests only: the exercises of the running workout.

export type SetRow = readonly [weight: number | null, reps: number | null];

const cardId = (place: number): string => testUuid(700 + place * 10);
export const setId = (place: number, position: number): string =>
  testUuid(701 + place * 10 + position);

/** A card of an exercise of the catalog with these sets, those at the places `done` done. */
export const seedCard = (
  app: AppHarness,
  place: number,
  exerciseSlug: string,
  sets: readonly SetRow[],
  done: readonly number[] = [],
): string => {
  const id = cardId(place);
  app.seed({
    [TABLE_NAME.WorkoutExercises]: [
      makeWorkoutExercise({ id, position: place, exerciseSlug, exerciseId: null }),
    ],
    [TABLE_NAME.WorkoutSets]: sets.map(([weight, reps], position) =>
      makeWorkoutSet({
        id: setId(place, position),
        workoutExerciseId: id,
        position,
        weight,
        reps,
        doneAt: done.includes(position) ? TEST_NOW : null,
      }),
    ),
  });
  return id;
};
