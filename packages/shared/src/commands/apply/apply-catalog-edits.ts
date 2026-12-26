import {
  exerciseAsEdited,
  hasCatalogEdits,
  resetEdits,
  saysAnything,
} from '../../exercise/catalog-edits';
import { newExerciseSets } from '../../exercise/exercise-form';
import type { ExerciseFields } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { PayloadOf } from '../command';
import { restoreCatalogExercisePayloadOf } from '../payloads/catalog-edits';
import { exerciseFormPayloadSchema } from '../payloads/exercise-form';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplySuccess } from './apply-result';
import { openCatalogExerciseOf } from './library-exercise-of';
import { putRefusal } from './known-groups';
import type { ReadModel } from './read-model';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';
import { placed, setChanges } from './set-changes';

// The user's edits of a catalog exercise (requirements 4.7): the row and the sets become what the
// command says, whole; the catalog stays as it is.

type Edits = PayloadOf<typeof COMMAND_KIND.SaveCatalogExercise>;
type StoredEdits = PayloadOf<typeof COMMAND_KIND.RestoreCatalogExercise>;

/**
 * The edits of an exercise and their sets, whole. There is a row only while it says something; the one
 * there is keeps its id.
 */
const writeEdits = (model: ReadModel, { sets, ...edits }: StoredEdits): ApplySuccess => {
  const row = model.getExerciseEdits(edits.exerciseSlug);
  const { id } = row ?? edits;
  const stored = row === null ? [] : model.getExerciseEditSets(id);
  const setRows = setChanges(TABLE_NAME.ExerciseEditSets, { editsId: id }, { sets, stored });
  if (saysAnything(edits, sets)) {
    const written = row === null ? insertRow : upsertRow;
    return applied([written(TABLE_NAME.ExerciseEdits, { ...edits, id }), ...setRows]);
  }
  return applied(row === null ? [] : [...setRows, deleteRow(TABLE_NAME.ExerciseEdits, id)]);
};

/** Whether what the edits make of the exercise could be the form of an own one. */
const isForm = (exercise: ExerciseFields, { id, sets }: Edits): boolean =>
  exerciseFormPayloadSchema.safeParse({
    ...exercise,
    id,
    sets: sets.length === 0 ? newExerciseSets(() => id) : sets,
  }).success;

/** The form saved. The requirements give it no «Отменить», so it has no inverse. */
export const applySaveCatalogExercise: Applier<typeof COMMAND_KIND.SaveCatalogExercise> = (
  model,
  command,
) => {
  const found = openCatalogExerciseOf(model, command.payload.exerciseSlug);
  if (!found.ok) return found;
  const exercise = exerciseAsEdited(found.catalog, command.payload);
  if (!isForm(exercise, command.payload)) return refuse(REFUSAL_REASON.InvalidPayload);
  const { sets, ...edits } = command.payload;
  // An edited group is stored whatever the type is; one that is not is the catalog's, if the type has any.
  const group = edits.changesGroup ? edits : exercise;
  return (
    putRefusal(found.groups, group) ?? writeEdits(model, { ...edits, sets: [...placed(sets)] })
  );
};

/** «Сбросить свои правки»: no edit is left. The inverse says all of them again. */
export const applyResetCatalogExercise: Applier<typeof COMMAND_KIND.ResetCatalogExercise> = (
  model,
  command,
) => {
  const { exerciseSlug } = command.payload;
  const found = openCatalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  const { edits: row, isCatalogGroupArchived } = found;
  const stored = row === null ? [] : model.getExerciseEditSets(row.id);
  if (row === null || !hasCatalogEdits(row, stored, isCatalogGroupArchived)) {
    return refuse(REFUSAL_REASON.NothingEdited);
  }
  const none = { id: row.id, exerciseSlug, ...resetEdits(isCatalogGroupArchived), sets: [] };
  return applied(writeEdits(model, none).changes, {
    kind: COMMAND_KIND.RestoreCatalogExercise,
    payload: restoreCatalogExercisePayloadOf(row, stored),
  });
};

/**
 * The «Отменить» of a reset: the rows as they were, whether a form could save them or not. They are not
 * checked against the catalog, which may have changed since they were saved, nor against the archive,
 * which holds no edits. Refused once the exercise is edited anew: what is left of a reset, or of a return
 * from the archive after it, is at most that it has no group.
 */
export const applyRestoreCatalogExercise: Applier<typeof COMMAND_KIND.RestoreCatalogExercise> = (
  model,
  command,
) => {
  const { exerciseSlug } = command.payload;
  if (model.getCatalogEntry(exerciseSlug) === null) {
    return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  }
  const row = model.getExerciseEdits(exerciseSlug);
  const isEditedAnew =
    row !== null && hasCatalogEdits(row, model.getExerciseEditSets(row.id), true);
  return isEditedAnew ? refuse(REFUSAL_REASON.EditsChanged) : writeEdits(model, command.payload);
};
