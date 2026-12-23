import { catalogFields, exerciseAsEdited, hasCatalogEdits } from '../../exercise/catalog-edits';
import { newExerciseSets } from '../../exercise/exercise-form';
import { FALLBACK_LOCALE } from '../../model/constants';
import { plannedSetOf } from '../../model/exercise';
import { editedCatalogExerciseSchema, NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import type { Command, PayloadOf } from '../command';
import { exerciseFormPayloadSchema } from '../payloads/exercise-form';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplySuccess } from './apply-result';
import type { ReadModel } from './read-model';
import { applied, refuse, upsertRow } from './row-change-builders';
import { setChanges } from './set-changes';

// The user's edits of a catalog exercise (requirements 4.7): the row and the sets become what the
// command says, whole; the catalog and the number of workouts stay as they are.

type Edits = PayloadOf<typeof COMMAND_KIND.SaveCatalogExercise>;

/** The row there is keeps its id: an account has one of each catalog exercise. */
const writeEdits = (
  model: ReadModel,
  { sets, ...edits }: Edits,
  command: Command,
): ApplySuccess => {
  const row = model.getExerciseEdits(edits.exerciseSlug);
  if (row === null && !hasCatalogEdits(edits, sets)) return applied([]);
  const { userId } = model;
  const { id, workoutCount } = row ?? { id: edits.id, workoutCount: 0 };
  const stored = model.getExerciseEditSets(id);
  return applied([
    upsertRow(TABLE_NAME.ExerciseEdits, { ...edits, id, userId, workoutCount }, command),
    ...setChanges(TABLE_NAME.ExerciseEditSets, { userId, editsId: id }, { sets, stored }, command),
  ]);
};

/** Whether what the edits come to over the catalog's entry could be the form of an own exercise. */
const isForm = (entry: CatalogEntry, { id, sets, ...edits }: Edits): boolean =>
  exerciseFormPayloadSchema.safeParse({
    ...exerciseAsEdited(catalogFields(entry, FALLBACK_LOCALE), edits),
    id,
    sets: sets.length === 0 ? newExerciseSets(() => id) : sets,
  }).success;

/** The form saved. The requirements give it no «Отменить», so it has no inverse. */
export const applySaveCatalogExercise: Applier<typeof COMMAND_KIND.SaveCatalogExercise> = (
  model,
  command,
) => {
  const entry = model.getCatalogEntry(command.payload.exerciseSlug);
  if (entry === null) return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  if (!isForm(entry, command.payload)) return refuse(REFUSAL_REASON.InvalidPayload);
  return writeEdits(model, command.payload, command);
};

/** «Сбросить свои правки»: no edit is left. The inverse says all of them again. */
export const applyResetCatalogExercise: Applier<typeof COMMAND_KIND.ResetCatalogExercise> = (
  model,
  command,
) => {
  const { exerciseSlug } = command.payload;
  if (model.getCatalogEntry(exerciseSlug) === null) {
    return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  }
  const row = model.getExerciseEdits(exerciseSlug);
  const stored = row === null ? [] : model.getExerciseEditSets(row.id);
  if (row === null || !hasCatalogEdits(row, stored)) return refuse(REFUSAL_REASON.NothingEdited);
  const none = { id: row.id, exerciseSlug, ...NO_CATALOG_EDITS, sets: [] };
  return applied(writeEdits(model, none, command).changes, {
    kind: COMMAND_KIND.RestoreCatalogExercise,
    payload: { ...editedCatalogExerciseSchema.parse(row), sets: stored.map(plannedSetOf) },
  });
};

/**
 * The «Отменить» of a reset: the edits as they were. They are not checked against the catalog, which
 * may have changed since they were saved.
 */
export const applyRestoreCatalogExercise: Applier<typeof COMMAND_KIND.RestoreCatalogExercise> = (
  model,
  command,
) =>
  model.getCatalogEntry(command.payload.exerciseSlug) === null
    ? refuse(REFUSAL_REASON.CatalogExerciseNotFound)
    : writeEdits(model, command.payload, command);
