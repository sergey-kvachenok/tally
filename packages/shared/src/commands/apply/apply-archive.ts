import { withoutGroup } from '../../exercise/catalog-edits';
import { listAfterReturn } from '../../exercise/groups';
import { exerciseEditsSchema, NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { catalogExerciseOf, openCatalogExerciseOf } from './catalog-exercise-of';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';

// The archive of catalog exercises (requirements 4.7, 4.9): a row says that the exercise is in it.
// The user's edits of the exercise stay as they are, but for the group of one whose group is in the
// archive too: it comes back without a group.

/** «Убрать в архив». */
export const applyArchiveCatalogExercise: Applier<typeof COMMAND_KIND.ArchiveCatalogExercise> = (
  model,
  command,
) => {
  const { editsId, ...row } = command.payload;
  const { exerciseSlug } = row;
  const found = openCatalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  return applied([insertRow(TABLE_NAME.ArchivedExercises, row)], {
    kind: COMMAND_KIND.UnarchiveCatalogExercise,
    payload: { exerciseSlug, editsId },
  });
};

/**
 * Out of the archive, to its group; without a group when that one is in the archive (requirements 4.9),
 * which is an edit. The first row of edits an exercise gets here has an id of its own (editsId): the one of
 * the row that goes may be taken by the edits of another exercise.
 */
export const applyUnarchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.UnarchiveCatalogExercise
> = (model, command) => {
  const { exerciseSlug, editsId } = command.payload;
  const found = catalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const row = model.getArchivedExercise(exerciseSlug);
  if (row === null) return refuse(REFUSAL_REASON.ExerciseNotArchived);
  const { id } = row;
  const out = deleteRow(TABLE_NAME.ArchivedExercises, id);
  if (listAfterReturn(found.list) === found.list) {
    return applied([out], {
      kind: COMMAND_KIND.ArchiveCatalogExercise,
      payload: { id, exerciseSlug, editsId },
    });
  }
  const edits = found.edits === null ? null : exerciseEditsSchema.parse(found.edits);
  const written =
    edits === null
      ? insertRow(TABLE_NAME.ExerciseEdits, {
          id: editsId,
          exerciseSlug,
          ...withoutGroup(NO_CATALOG_EDITS),
        })
      : upsertRow(TABLE_NAME.ExerciseEdits, { ...edits, ...withoutGroup(edits) });
  return applied([out, written], {
    kind: COMMAND_KIND.RearchiveCatalogExercise,
    payload: { id, exerciseSlug, edits },
  });
};

/** The «Отменить» of a return without a group: in the archive again, the edits as they were. */
export const applyRearchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.RearchiveCatalogExercise
> = (model, command) => {
  const { edits, ...row } = command.payload;
  const found = openCatalogExerciseOf(model, row.exerciseSlug);
  if (!found.ok) return found;
  const back = insertRow(TABLE_NAME.ArchivedExercises, row);
  if (edits !== null) return applied([back, upsertRow(TABLE_NAME.ExerciseEdits, edits)]);
  return applied([
    back,
    ...(found.edits === null ? [] : [deleteRow(TABLE_NAME.ExerciseEdits, found.edits.id)]),
  ]);
};
