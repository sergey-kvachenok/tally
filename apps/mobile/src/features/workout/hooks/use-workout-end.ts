import { COMMAND_KIND } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';

import { showDone } from '@/lib/store/show-message';
import { useGesture } from '@/lib/store/use-gesture';

import { goToWorkout } from './go-to-workout';
import { forgetWorkoutUi } from './workout-ui-store';

/** The two ways a workout ends (requirements 5.2, 5.5). Its screen leaves by itself once it runs no more. */
export const useWorkoutEnd = (workoutId: string) => {
  const gesture = useGesture();
  const finish = () => {
    const isFinished = gesture({
      kind: COMMAND_KIND.FinishWorkout,
      payload: ({ now }) => ({ id: workoutId, finishedAt: now }),
    });
    if (!isFinished) return;
    forgetWorkoutUi();
    showDone({ key: MESSAGE_KEY.ToastWorkoutSaved });
  };
  const cancel = () => {
    const isCancelled = gesture(
      { kind: COMMAND_KIND.CancelWorkout, payload: { id: workoutId } },
      { onUndone: goToWorkout },
    );
    if (isCancelled) forgetWorkoutUi();
  };
  return { finish, cancel };
};
