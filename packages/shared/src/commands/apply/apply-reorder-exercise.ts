import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';

/**
 * Drag handle or the move on a card's first "✓": `order` names every card of the workout
 * once; positions become 0..n-1 in that order. Undo restores the previous order.
 */
export const applyReorderExercise: Applier<typeof COMMAND_KIND.ReorderExercise> = (
  model,
  command,
) => {
  const { workoutId, order, source } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  const cards = model.getExercisesOfWorkout(workoutId);
  const byId = new Map(cards.map((card) => [card.id, card]));
  if (order.length !== cards.length || order.some((id) => !byId.has(id))) {
    return refuse(REFUSAL_REASON.OrderMismatch);
  }
  const changes = order
    .filter((id, position) => byId.get(id)?.position !== position)
    .map((id) =>
      updateRow(TABLE_NAME.WorkoutExercises, id, { position: order.indexOf(id) }, command),
    );
  return applied(changes, {
    kind: COMMAND_KIND.ReorderExercise,
    payload: { workoutId, order: cards.map((card) => card.id), source },
  });
};
