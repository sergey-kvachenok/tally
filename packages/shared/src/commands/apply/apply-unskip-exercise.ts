import { TABLE_NAME } from '../../model/table-name';
import { WORKOUT_EXERCISE_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findCardInWorkout } from './card-lookups';
import { isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';

/** "Bring back": a skipped card is pending again; undo skips it with the same reason. */
export const applyUnskipExercise: Applier<typeof COMMAND_KIND.UnskipExercise> = (
  model,
  command,
) => {
  const { workoutExerciseId: id } = command.payload;
  const found = findCardInWorkout(model, id);
  if (isRefusal(found)) return found;
  const { card } = found;
  if (card.status !== WORKOUT_EXERCISE_STATUS.Skipped) {
    return refuse(REFUSAL_REASON.WorkoutExerciseNotSkipped);
  }
  const patch = { status: WORKOUT_EXERCISE_STATUS.Pending, skipReason: null, skippedAt: null };
  return applied([updateRow(TABLE_NAME.WorkoutExercises, id, patch, command)], {
    kind: COMMAND_KIND.SkipExercise,
    // A card skipped by SkipExercise always has skippedAt; updatedAt is the fallback.
    payload: {
      workoutExerciseId: id,
      reason: card.skipReason,
      skippedAt: card.skippedAt ?? card.updatedAt,
    },
  });
};
