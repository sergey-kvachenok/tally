import { TABLE_NAME } from '../../model/table-name';
import type { UserExercise } from '../../model/user-exercise';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplyResult, Clock } from './apply-result';
import type { ReadModel } from './read-model';
import {
  applied,
  isLater,
  newRowClocks,
  previousValues,
  refuse,
  updateRow,
  upsertRow,
} from './row-change-builders';

type Upsert = CommandOf<typeof COMMAND_KIND.UpsertExercise>;

/**
 * A new library row. A catalog exercise the account already has a live row for (touched on
 * another device offline) becomes a row merged into that one, so cards that name this id keep
 * their sets and land on the live row; its fields (step, unit, …) reach the live row when this
 * command is the later write (LWW by clientTs; decisions/commands.md). No inverse: not
 * destructive.
 */
const createExercise = (model: ReadModel, command: Upsert, clock: Clock): ApplyResult => {
  const { exerciseId: id, ...fields } = command.payload;
  const { catalogId, ...editable } = fields;
  if (catalogId !== null && !model.hasCatalogExercise(catalogId)) {
    return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  }
  const live = catalogId === null ? null : model.getExerciseByCatalogId(catalogId);
  const row: UserExercise = {
    id,
    userId: model.userId,
    ...fields,
    hidden: false,
    archivedAt: null,
    mergedInto: live?.id ?? null,
    ...newRowClocks(command, clock),
  };
  const lww =
    live !== null && isLater(command.clientTs, live.clientTs)
      ? [updateRow(TABLE_NAME.UserExercises, live.id, editable, command)]
      : [];
  return applied([upsertRow(TABLE_NAME.UserExercises, row, command), ...lww]);
};

/**
 * "Create „…“" from the search sheet, first touch of a catalog exercise, the step chip and
 * kg/lb of an exercise. An edit replaces the editable fields of the row (of the row it was
 * merged into, for a merged one); its undo restores them. The catalog link never changes.
 */
export const applyUpsertExercise: Applier<typeof COMMAND_KIND.UpsertExercise> = (
  model,
  command,
  clock,
) => {
  const { exerciseId: id, catalogId, ...fields } = command.payload;
  const existing = model.getExercise(id);
  if (existing === null) return createExercise(model, command, clock);
  if (existing.catalogId !== catalogId) return refuse(REFUSAL_REASON.ExerciseCatalogChanged);
  const target =
    (existing.mergedInto === null ? null : model.getExercise(existing.mergedInto)) ?? existing;
  return applied([updateRow(TABLE_NAME.UserExercises, target.id, fields, command)], {
    kind: COMMAND_KIND.UpsertExercise,
    payload: { exerciseId: target.id, catalogId, ...previousValues(target, fields) },
  });
};
