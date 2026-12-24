import { withoutGroup } from '../../exercise/catalog-edits';
import { listAfterReturn } from '../../exercise/groups';
import { editedCatalogExerciseSchema, NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { catalogExerciseOf, openCatalogExerciseOf } from './catalog-exercise-of';
import { applied, deleteRow, refuse, upsertRow } from './row-change-builders';

// The archive of catalog exercises (requirements 4.7, 4.9): a row says that the exercise is in it.
// The user's edits of the exercise stay as they are, but for the group of one whose group is in the
// archive too: it comes back without a group.

/** «Убрать в архив». */
export const applyArchiveCatalogExercise: Applier<typeof COMMAND_KIND.ArchiveCatalogExercise> = (
  model,
  command,
) => {
  const { exerciseSlug } = command.payload;
  const found = openCatalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const row = { ...command.payload, userId: model.userId };
  return applied([upsertRow(TABLE_NAME.ArchivedExercises, row, command)], {
    kind: COMMAND_KIND.UnarchiveCatalogExercise,
    payload: { exerciseSlug },
  });
};

/**
 * Out of the archive, to its group; without a group when that one is in the archive (requirements 4.9),
 * which is an edit. The first row of edits an exercise gets here takes the id of the row that goes.
 */
export const applyUnarchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.UnarchiveCatalogExercise
> = (model, command) => {
  const { exerciseSlug } = command.payload;
  const found = catalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const row = model.getArchivedExercise(exerciseSlug);
  if (row === null) return refuse(REFUSAL_REASON.ExerciseNotArchived);
  const { id } = row;
  const out = deleteRow(TABLE_NAME.ArchivedExercises, id, command);
  if (listAfterReturn(found.list) === found.list) {
    return applied([out], {
      kind: COMMAND_KIND.ArchiveCatalogExercise,
      payload: { id, exerciseSlug },
    });
  }
  const before = editedCatalogExerciseSchema.parse(
    found.edits ?? { id, exerciseSlug, ...NO_CATALOG_EDITS },
  );
  const { userId } = model;
  const edits = { ...before, ...withoutGroup(before), userId };
  return applied([out, upsertRow(TABLE_NAME.ExerciseEdits, edits, command)], {
    kind: COMMAND_KIND.RearchiveCatalogExercise,
    payload: { id, edits: before },
  });
};

/** The «Отменить» of a return without a group: in the archive again, the edits as they were. */
export const applyRearchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.RearchiveCatalogExercise
> = (model, command) => {
  const { id, edits } = command.payload;
  const { exerciseSlug } = edits;
  const found = openCatalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const { userId } = model;
  return applied([
    upsertRow(TABLE_NAME.ArchivedExercises, { id, userId, exerciseSlug }, command),
    upsertRow(TABLE_NAME.ExerciseEdits, { ...edits, userId }, command),
  ]);
};
