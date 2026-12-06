import { TABLE_NAME } from '../../model/table-name';
import type { UserExercise } from '../../model/user-exercise';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import {
  applied,
  newRowClocks,
  previousValues,
  refuse,
  updateRow,
  upsertRow,
} from './row-change-builders';

/**
 * Create an exercise ("Create „…“", first touch of a catalog one) or replace its editable
 * fields (step chip, kg/lb of the exercise). A new row has no inverse: it is not destructive
 * and AddExercise's undo removes the card. An edit's undo restores the previous fields. The
 * catalog link never changes and a catalog exercise has one library row.
 */
export const applyUpsertExercise: Applier<typeof COMMAND_KIND.UpsertExercise> = (
  model,
  command,
  clock,
) => {
  const { exerciseId: id, ...fields } = command.payload;
  const existing = model.getExercise(id);
  if (existing !== null) {
    if (existing.catalogId !== fields.catalogId) {
      return refuse(REFUSAL_REASON.ExerciseCatalogChanged);
    }
    return applied([updateRow(TABLE_NAME.UserExercises, id, fields, command)], {
      kind: COMMAND_KIND.UpsertExercise,
      payload: { exerciseId: id, ...previousValues(existing, fields) },
    });
  }
  if (fields.catalogId !== null && model.getExerciseByCatalogId(fields.catalogId) !== null) {
    return refuse(REFUSAL_REASON.ExerciseCatalogTaken);
  }
  const row: UserExercise = {
    id,
    userId: model.userId,
    ...fields,
    hidden: false,
    archivedAt: null,
    mergedInto: null,
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.UserExercises, row, command)]);
};
