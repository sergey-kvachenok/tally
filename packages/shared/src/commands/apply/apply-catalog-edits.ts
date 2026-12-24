import {
  exerciseAsEdited,
  hasCatalogEdits,
  resetEdits,
  saysAnything,
} from '../../exercise/catalog-edits';
import { newExerciseSets } from '../../exercise/exercise-form';
import { type ExerciseFields, plannedSetOf } from '../../model/exercise';
import { editedCatalogExerciseSchema } from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { Command, PayloadOf } from '../command';
import { exerciseFormPayloadSchema } from '../payloads/exercise-form';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplySuccess } from './apply-result';
import { openCatalogExerciseOf } from './catalog-exercise-of';
import { groupRefusal } from './known-groups';
import type { ReadModel } from './read-model';
import { applied, refuse, upsertRow } from './row-change-builders';
import { setChanges } from './set-changes';

// The user's edits of a catalog exercise (requirements 4.7): the row and the sets become what the
// command says, whole; the catalog stays as it is.

type Edits = PayloadOf<typeof COMMAND_KIND.SaveCatalogExercise>;

/** The row there is keeps its id: an account has one of each catalog exercise. */
const writeEdits = (
  model: ReadModel,
  { sets, ...edits }: Edits,
  command: Command,
): ApplySuccess => {
  const row = model.getExerciseEdits(edits.exerciseSlug);
  if (row === null && !saysAnything(edits, sets)) return applied([]);
  const { userId } = model;
  const { id } = row ?? edits;
  const stored = model.getExerciseEditSets(id);
  return applied([
    upsertRow(TABLE_NAME.ExerciseEdits, { ...edits, id, userId }, command),
    ...setChanges(TABLE_NAME.ExerciseEditSets, { userId, editsId: id }, { sets, stored }, command),
  ]);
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
  return groupRefusal(found.groups, exercise) ?? writeEdits(model, command.payload, command);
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
  return applied(writeEdits(model, none, command).changes, {
    kind: COMMAND_KIND.RestoreCatalogExercise,
    payload: { ...editedCatalogExerciseSchema.parse(row), sets: stored.map(plannedSetOf) },
  });
};

/**
 * The «Отменить» of a reset: the edits as they were. They are not checked against the catalog, which
 * may have changed since they were saved, nor against the archive, which holds no edits.
 */
export const applyRestoreCatalogExercise: Applier<typeof COMMAND_KIND.RestoreCatalogExercise> = (
  model,
  command,
) =>
  model.getCatalogEntry(command.payload.exerciseSlug) === null
    ? refuse(REFUSAL_REASON.CatalogExerciseNotFound)
    : writeEdits(model, command.payload, command);
