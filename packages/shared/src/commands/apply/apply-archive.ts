import { isSameEdits, withoutGroup } from '../../exercise/catalog-edits';
import { listAfterReturn } from '../../exercise/groups';
import {
  type ExerciseEdits,
  exerciseEditsSchema,
  NO_CATALOG_EDITS,
} from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { PayloadOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { catalogExerciseOf, openCatalogExerciseOf } from './catalog-exercise-of';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';

// The archive of catalog exercises (requirements 4.7, 4.9): a row says that the exercise is in it.
// The user's edits of the exercise stay as they are, but for the group of one whose group is in the
// archive too: it comes back without a group.

type Rearchived = PayloadOf<typeof COMMAND_KIND.RearchiveCatalogExercise>;

/** The row of edits a return without a group leaves of the one there was. */
const editsWithoutGroup = ({
  exerciseSlug,
  editsId,
  edits,
}: Pick<Rearchived, 'exerciseSlug' | 'editsId' | 'edits'>): ExerciseEdits =>
  edits === null
    ? { id: editsId, exerciseSlug, ...withoutGroup(NO_CATALOG_EDITS) }
    : { ...edits, ...withoutGroup(edits) };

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
  const undone = { id, exerciseSlug, editsId, edits };
  const write = edits === null ? insertRow : upsertRow;
  return applied([out, write(TABLE_NAME.ExerciseEdits, editsWithoutGroup(undone))], {
    kind: COMMAND_KIND.RearchiveCatalogExercise,
    payload: undone,
  });
};

/**
 * The «Отменить» of a return without a group: in the archive again, the edits as they were. Refused once
 * they are not what the return left: what was edited since would be lost without a word.
 */
export const applyRearchiveCatalogExercise: Applier<
  typeof COMMAND_KIND.RearchiveCatalogExercise
> = (model, command) => {
  const { edits, editsId, ...row } = command.payload;
  const found = openCatalogExerciseOf(model, row.exerciseSlug);
  if (!found.ok) return found;
  const left = editsWithoutGroup(command.payload);
  const isAsLeft = found.edits?.id === left.id && isSameEdits(found.edits, left);
  // The row that goes would take its sets with it; the return gave it none.
  if (!isAsLeft || (edits === null && model.getExerciseEditSets(editsId).length > 0)) {
    return refuse(REFUSAL_REASON.EditsChanged);
  }
  return applied([
    insertRow(TABLE_NAME.ArchivedExercises, row),
    edits === null
      ? deleteRow(TABLE_NAME.ExerciseEdits, editsId)
      : upsertRow(TABLE_NAME.ExerciseEdits, edits),
  ]);
};
