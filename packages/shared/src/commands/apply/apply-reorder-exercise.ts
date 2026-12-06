import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, updateRow } from './row-change-builders';

/**
 * Drag handle or the move on a card's first "✓": the cards `order` names come first in that
 * order, the cards it does not name (added on another device meanwhile) follow in their own
 * order; ids the workout does not have are ignored, so a reorder made offline never refuses
 * (decisions/commands.md). Positions become 0..n-1; undo restores the previous order.
 */
export const applyReorderExercise: Applier<typeof COMMAND_KIND.ReorderExercise> = (
  model,
  command,
) => {
  const { workoutId, order, source } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  const cards = model.getExercisesOfWorkout(workoutId);
  const current = cards.map((card) => card.id);
  const named = order.filter((id) => current.includes(id));
  const next = [...named, ...current.filter((id) => !named.includes(id))];
  const changes = cards
    .filter((card) => next.indexOf(card.id) !== card.position)
    .map((card) =>
      updateRow(TABLE_NAME.WorkoutExercises, card.id, { position: next.indexOf(card.id) }, command),
    );
  // A workout without cards has no order to restore.
  if (current.length === 0) return applied(changes);
  return applied(changes, {
    kind: COMMAND_KIND.ReorderExercise,
    payload: { workoutId, order: current, source },
  });
};
