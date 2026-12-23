import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { catalogExerciseOf } from './catalog-exercise-of';
import { applied, deleteRow, refuse, upsertRow } from './row-change-builders';

// The archive of catalog exercises (requirements 4.7, 4.9): a row says that the exercise is in it.
// Neither command reads or writes the user's edits of the exercise.

/** «Убрать в архив». */
export const applyArchiveCatalogExercise: Applier<typeof COMMAND_KIND.ArchiveCatalogExercise> = (
  model,
  command,
) => {
  const { exerciseSlug } = command.payload;
  const found = catalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const row = { ...command.payload, userId: model.userId };
  return applied([upsertRow(TABLE_NAME.ArchivedExercises, row, command)], {
    kind: COMMAND_KIND.UnarchiveCatalogExercise,
    payload: { exerciseSlug },
  });
};

/** Out of the archive. */
export const applyUnarchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.UnarchiveCatalogExercise
> = (model, command) => {
  const { exerciseSlug } = command.payload;
  if (model.getCatalogEntry(exerciseSlug) === null) {
    return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  }
  const row = model.getArchivedExercise(exerciseSlug);
  return row === null
    ? refuse(REFUSAL_REASON.ExerciseNotArchived)
    : applied([deleteRow(TABLE_NAME.ArchivedExercises, row.id, command)]);
};
