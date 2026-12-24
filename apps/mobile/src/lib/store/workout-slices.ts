import type { ReadModel } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';

import type { Projection } from './app-state';
import { readAgain, withIds } from './read-again';
import type { TouchedRow } from './touched-rows';

// The slices of the workouts, of the cards in them and of their sets.

export type WorkoutSlices = Pick<
  Projection,
  'workouts' | 'workoutExercises' | 'workoutExerciseIds' | 'workoutSets' | 'workoutSetIds'
>;

/** The slices after the `touched` rows were written; without them, of every row there is. */
export const workoutSlices = (
  model: ReadModel,
  previous: WorkoutSlices,
  touched?: readonly TouchedRow[],
): WorkoutSlices => {
  const cards = withIds(
    readAgain(model, TABLE_NAME.WorkoutExercises, previous.workoutExercises, touched),
    ({ workoutId }) => workoutId,
    { rows: previous.workoutExercises, ids: previous.workoutExerciseIds },
  );
  const sets = withIds(
    readAgain(model, TABLE_NAME.WorkoutSets, previous.workoutSets, touched),
    ({ workoutExerciseId }) => workoutExerciseId,
    { rows: previous.workoutSets, ids: previous.workoutSetIds },
  );
  return {
    workouts: readAgain(model, TABLE_NAME.Workouts, previous.workouts, touched),
    workoutExercises: cards.rows,
    workoutExerciseIds: cards.ids,
    workoutSets: sets.rows,
    workoutSetIds: sets.ids,
  };
};
