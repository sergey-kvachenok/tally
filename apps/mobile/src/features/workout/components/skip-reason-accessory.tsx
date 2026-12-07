import type { SkipReason } from '@tally/shared/model';

import { setToastAccessory, TOAST_ACCESSORY, toastStore } from '@/lib/store/toast-store';

import { useWorkoutActions } from '../hooks/use-workout-actions';
import { SkipReasonChips } from './skip-reason-chips';

type Props = {
  readonly toastId: string;
  readonly workoutExerciseId: string;
  readonly reason: SkipReason | null;
};

/** Under "Skipped · Undo": a chip records the reason (SkipExercise again); the toast stays. */
export const SkipReasonAccessory = ({ toastId, workoutExerciseId, reason }: Props) => {
  const actions = useWorkoutActions();
  return (
    <SkipReasonChips
      picked={reason}
      onPick={(next) => {
        actions.skip(workoutExerciseId, next);
        setToastAccessory(toastStore, toastId, {
          kind: TOAST_ACCESSORY.SkipReason,
          workoutExerciseId,
          reason: next,
        });
      }}
    />
  );
};
