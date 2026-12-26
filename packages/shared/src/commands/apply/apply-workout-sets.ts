import { hasRoomForSet, isOnlySet, setToRepeat } from '../../exercise/set-editor';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { WorkoutExercise, WorkoutSet } from '../../model/workout';
import {
  canBeDone,
  editedNumbers,
  isDone,
  mayHold,
  setNumbersOf,
  setsOnDone,
} from '../../workout/card-sets';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { movedToPlace, placeAtEnd, withRowsBack } from './place-changes';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';
import { type Found, runningWorkoutOf } from './running-workout-of';

// The sets of the running workout (requirements 5.2). Which of the gestures have an inverse:
// decisions/commands.md, "A workout is written by its gestures".

type SetOfCard = { readonly set: WorkoutSet; readonly card: WorkoutExercise };

/** A set of the running workout, done or not. */
const runningSetOf = (model: ReadModel, id: string): Found<SetOfCard> => {
  const set = model.getWorkoutSet(id);
  const card = set === null ? null : model.getWorkoutExercise(set.workoutExerciseId);
  if (set === null || card === null) return refuse(REFUSAL_REASON.WorkoutSetNotFound);
  const running = runningWorkoutOf(model, card.workoutId);
  return running.ok ? { ok: true, set, card } : running;
};

/** The numbers of one set, and of no other. A done one is corrected: it stays done, and when it was. */
export const applyEditWorkoutSet: Applier<typeof COMMAND_KIND.EditWorkoutSet> = (
  model,
  command,
) => {
  const { id, ...changed } = command.payload;
  const found = runningSetOf(model, id);
  if (!found.ok) return found;
  const { card, set } = found;
  const numbers = editedNumbers(card, set, changed);
  if (numbers === null) return refuse(REFUSAL_REASON.WorkoutSetIncomplete);
  if (!mayHold(card, numbers)) return refuse(REFUSAL_REASON.ValueNotRecorded);
  return applied([upsertRow(TABLE_NAME.WorkoutSets, { ...set, ...numbers })]);
};

/** «Готово»: the set is done with the numbers it has; the later ones get those they have none of (setsOnDone). */
export const applyCompleteWorkoutSet: Applier<typeof COMMAND_KIND.CompleteWorkoutSet> = (
  model,
  command,
) => {
  const { id, doneAt } = command.payload;
  const found = runningSetOf(model, id);
  if (!found.ok) return found;
  const { card, set } = found;
  if (isDone(set)) return refuse(REFUSAL_REASON.WorkoutSetDone);
  if (!canBeDone(card, set)) return refuse(REFUSAL_REASON.WorkoutSetIncomplete);
  return applied(
    setsOnDone(card, model.getWorkoutSets([card.id]), set, doneAt).map((row) =>
      upsertRow(TABLE_NAME.WorkoutSets, row),
    ),
  );
};

type CardSets = { readonly card: WorkoutExercise; readonly sets: readonly WorkoutSet[] };

/** The sets of a card of the running workout, once one with the `id` may join them. */
const setsToJoin = (model: ReadModel, id: string, cardId: string): Found<CardSets> => {
  if (model.getWorkoutSet(id) !== null) return refuse(REFUSAL_REASON.WorkoutSetExists);
  const card = model.getWorkoutExercise(cardId);
  if (card === null) return refuse(REFUSAL_REASON.WorkoutCardNotFound);
  const running = runningWorkoutOf(model, card.workoutId);
  if (!running.ok) return running;
  const sets = model.getWorkoutSets([card.id]);
  return hasRoomForSet(sets) ? { ok: true, card, sets } : refuse(REFUSAL_REASON.WorkoutSetsFull);
};

/** «+ Подход»: one more set at the end, to be done, with the numbers of the last. */
export const applyAddWorkoutSet: Applier<typeof COMMAND_KIND.AddWorkoutSet> = (model, command) => {
  const { id, workoutExerciseId } = command.payload;
  const found = setsToJoin(model, id, workoutExerciseId);
  if (!found.ok) return found;
  const last = setToRepeat(found.sets);
  if (last === undefined) return refuse(REFUSAL_REASON.WorkoutSetNotFound);
  return applied([
    insertRow(TABLE_NAME.WorkoutSets, {
      id,
      workoutExerciseId,
      position: placeAtEnd(found.sets),
      ...setNumbersOf(last),
      doneAt: null,
    }),
  ]);
};

const movedSets = (sets: readonly WorkoutSet[]): readonly RowChange[] =>
  movedToPlace(sets).map((set) => upsertRow(TABLE_NAME.WorkoutSets, set));

/** «Удалить» at a set, done or not; the later ones close up. The only one stays. */
export const applyDeleteWorkoutSet: Applier<typeof COMMAND_KIND.DeleteWorkoutSet> = (
  model,
  command,
) => {
  const { id } = command.payload;
  const found = runningSetOf(model, id);
  if (!found.ok) return found;
  const sets = model.getWorkoutSets([found.card.id]);
  if (isOnlySet(sets)) return refuse(REFUSAL_REASON.WorkoutSetOnly);
  return applied(
    [deleteRow(TABLE_NAME.WorkoutSets, id), ...movedSets(sets.filter((set) => set.id !== id))],
    { kind: COMMAND_KIND.RestoreWorkoutSet, payload: { ...found.set } },
  );
};

/** The «Отменить» of a delete: the row as it was, at its place. */
export const applyRestoreWorkoutSet: Applier<typeof COMMAND_KIND.RestoreWorkoutSet> = (
  model,
  command,
) => {
  const set = command.payload;
  const found = setsToJoin(model, set.id, set.workoutExerciseId);
  if (!found.ok) return found;
  return applied([
    insertRow(TABLE_NAME.WorkoutSets, set),
    ...movedSets(withRowsBack(found.sets, [set])),
  ]);
};
