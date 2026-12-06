import { TABLE_NAME } from '../../model/table-name';
import { WORKOUT_EXERCISE_STATUS } from '../../model/workout-constants';
import type { InverseCommand } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findCardInWorkout } from './card-lookups';
import { isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';

/**
 * "Skip": the card turns grey with an optional reason; on a skipped card it changes the reason
 * (the chips under the toast). Undo returns the card to pending, or to its previous reason.
 */
export const applySkipExercise: Applier<typeof COMMAND_KIND.SkipExercise> = (model, command) => {
  const { workoutExerciseId: id, reason, skippedAt } = command.payload;
  const found = findCardInWorkout(model, id);
  if (isRefusal(found)) return found;
  const { card } = found;
  if (card.status === WORKOUT_EXERCISE_STATUS.Done) {
    return refuse(REFUSAL_REASON.WorkoutExerciseDone);
  }
  const patch = { status: WORKOUT_EXERCISE_STATUS.Skipped, skipReason: reason, skippedAt };
  const inverse: InverseCommand =
    card.status === WORKOUT_EXERCISE_STATUS.Skipped
      ? {
          kind: COMMAND_KIND.SkipExercise,
          // A card skipped by SkipExercise always has skippedAt; updatedAt is the fallback.
          payload: {
            workoutExerciseId: id,
            reason: card.skipReason,
            skippedAt: card.skippedAt ?? card.updatedAt,
          },
        }
      : { kind: COMMAND_KIND.UnskipExercise, payload: { workoutExerciseId: id } };
  return applied([updateRow(TABLE_NAME.WorkoutExercises, id, patch, command)], inverse);
};
