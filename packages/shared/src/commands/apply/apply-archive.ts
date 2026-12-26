import { isSameEdits, withoutGroup } from '../../exercise/catalog-edits';
import { listAfterReturn } from '../../exercise/groups';
import { type Exercise, exerciseSchema } from '../../model/exercise';
import {
  type ExerciseEdits,
  exerciseEditsSchema,
  NO_CATALOG_EDITS,
} from '../../model/exercise-edits';
import { NO_GROUP } from '../../model/group';
import { exerciseKeyOf } from '../../model/named-exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { PayloadOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { type KnownExercise, libraryExerciseOf, openExerciseOf } from './library-exercise-of';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';

// The archive of exercises (requirements 4.7, 4.9): a row says that the exercise is in it. An own
// exercise and the user's edits of a catalog one stay as they are, but for the group of one whose group is
// in the archive too: it comes back without a group, which is written to its row, or to its edits.

type Rearchived = PayloadOf<typeof COMMAND_KIND.RearchiveExercise>;
/** What a return without a group changes, as it was. */
type Before = Pick<Rearchived, 'editsId' | 'exerciseSlug' | 'edits' | 'exercise'>;

/** «Убрать в архив». */
export const applyArchiveExercise: Applier<typeof COMMAND_KIND.ArchiveExercise> = (
  model,
  command,
) => {
  const { editsId, ...row } = command.payload;
  const { exerciseSlug, exerciseId } = row;
  const found = openExerciseOf(model, row);
  if (!found.ok) return found;
  return applied([insertRow(TABLE_NAME.ArchivedExercises, row)], {
    kind: COMMAND_KIND.UnarchiveExercise,
    payload: { exerciseSlug, exerciseId, editsId },
  });
};

const ownWithoutGroup = (exercise: Exercise): Exercise => ({ ...exercise, ...NO_GROUP });

/** The first row of edits an exercise gets has an id of its own; null: the exercise is an own one. */
const editsWithoutGroup = ({ exerciseSlug, editsId, edits }: Before): ExerciseEdits | null => {
  if (edits !== null) return { ...edits, ...withoutGroup(edits) };
  return exerciseSlug === null
    ? null
    : { id: editsId, exerciseSlug, ...withoutGroup(NO_CATALOG_EDITS) };
};

const takenOutOfGroup = (before: Before): readonly RowChange[] => {
  if (before.exercise !== null) {
    return [upsertRow(TABLE_NAME.Exercises, ownWithoutGroup(before.exercise))];
  }
  const edits = editsWithoutGroup(before);
  if (edits === null) return [];
  const write = before.edits === null ? insertRow : upsertRow;
  return [write(TABLE_NAME.ExerciseEdits, edits)];
};

/**
 * Out of the archive, to its group; without a group when that one is in the archive (requirements 4.9). The
 * first row of edits a catalog exercise gets here has an id of its own (editsId): the one of the row that
 * goes may be taken by the edits of another exercise.
 */
export const applyUnarchiveExercise: Applier<typeof COMMAND_KIND.UnarchiveExercise> = (
  model,
  command,
) => {
  const { editsId, ...named } = command.payload;
  const found = libraryExerciseOf(model, named);
  if (!found.ok) return found;
  const row = model.getArchivedExercise(exerciseKeyOf(named) ?? '');
  if (row === null) return refuse(REFUSAL_REASON.ExerciseNotArchived);
  const { id } = row;
  const out = deleteRow(TABLE_NAME.ArchivedExercises, id);
  if (listAfterReturn(found.list) === found.list) {
    return applied([out], {
      kind: COMMAND_KIND.ArchiveExercise,
      payload: { id, ...named, editsId },
    });
  }
  const undone = {
    id,
    ...named,
    editsId,
    edits: exerciseEditsSchema.nullable().parse(found.edits),
    exercise: exerciseSchema.nullable().parse(found.own),
  };
  return applied([out, ...takenOutOfGroup(undone)], {
    kind: COMMAND_KIND.RearchiveExercise,
    payload: undone,
  });
};

/** Whether the exercise is still what the return without a group left of it. */
const isAsLeft = (model: ReadModel, { own, edits }: KnownExercise, before: Before): boolean => {
  if (before.exercise !== null) {
    const left = ownWithoutGroup(before.exercise);
    return (Object.keys(left) as (keyof Exercise)[]).every((field) => own?.[field] === left[field]);
  }
  const left = editsWithoutGroup(before);
  if (left === null || edits?.id !== left.id || !isSameEdits(edits, left)) return false;
  // A row that goes would take its sets with it; the return gave it none.
  return before.edits !== null || model.getExerciseEditSets(before.editsId).length === 0;
};

/**
 * The «Отменить» of a return without a group: in the archive again, and its row or its edits as they were.
 * Refused once they are not what the return left: what was edited since would be lost without a word.
 */
export const applyRearchiveExercise: Applier<typeof COMMAND_KIND.RearchiveExercise> = (
  model,
  command,
) => {
  const { edits, exercise, editsId, ...row } = command.payload;
  const found = openExerciseOf(model, row);
  if (!found.ok) return found;
  if (!isAsLeft(model, found, command.payload)) return refuse(REFUSAL_REASON.EditsChanged);
  const inGroup = () => {
    if (exercise !== null) return upsertRow(TABLE_NAME.Exercises, exercise);
    return edits === null
      ? deleteRow(TABLE_NAME.ExerciseEdits, editsId)
      : upsertRow(TABLE_NAME.ExerciseEdits, edits);
  };
  return applied([insertRow(TABLE_NAME.ArchivedExercises, row), inGroup()]);
};
