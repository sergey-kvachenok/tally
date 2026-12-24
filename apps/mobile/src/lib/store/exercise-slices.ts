import type { ReadModel } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';

import type { Projection } from './app-state';
import { readAgain, withIds } from './read-again';
import type { TouchedRow } from './touched-rows';
import type { WorkoutSlices } from './workout-slices';

// The slices of the groups, of the own exercises, of the edits of the catalog's, of the sets of both and
// of the archive.

type ExerciseSlices = Omit<Projection, 'settings' | keyof WorkoutSlices>;

/** The slices after the `touched` rows were written; without them, of every row there is. */
export const exerciseSlices = (
  model: ReadModel,
  previous: ExerciseSlices,
  touched?: readonly TouchedRow[],
): ExerciseSlices => {
  const own = withIds(
    readAgain(model, TABLE_NAME.ExerciseSets, previous.exerciseSets, touched),
    ({ exerciseId }) => exerciseId,
    { rows: previous.exerciseSets, ids: previous.exerciseSetIds },
  );
  const edited = withIds(
    readAgain(model, TABLE_NAME.ExerciseEditSets, previous.exerciseEditSets, touched),
    ({ editsId }) => editsId,
    { rows: previous.exerciseEditSets, ids: previous.exerciseEditSetIds },
  );
  return {
    ownGroups: readAgain(model, TABLE_NAME.OwnGroups, previous.ownGroups, touched),
    groupPlaces: readAgain(model, TABLE_NAME.GroupPlaces, previous.groupPlaces, touched),
    archivedGroups: readAgain(model, TABLE_NAME.ArchivedGroups, previous.archivedGroups, touched),
    exercises: readAgain(model, TABLE_NAME.Exercises, previous.exercises, touched),
    exerciseSets: own.rows,
    exerciseSetIds: own.ids,
    exerciseEdits: readAgain(model, TABLE_NAME.ExerciseEdits, previous.exerciseEdits, touched),
    exerciseEditSets: edited.rows,
    exerciseEditSetIds: edited.ids,
    archivedExercises: readAgain(
      model,
      TABLE_NAME.ArchivedExercises,
      previous.archivedExercises,
      touched,
    ),
  };
};
