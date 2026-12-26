import { exerciseHistoryMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID } from '@tally/shared/model';

import { ICON, InactiveAction } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

type Props = {
  /** In how many finished workouts the exercise stands; null: that could not be read. */
  readonly workouts: number | null;
};

/**
 * «История и прогресс · 3 тренировки» (requirements 4.7). It opens the screen of the exercise once there is
 * one (step 13a); until then it is inactive and says so, the one exception of `.claude/rules/mobile-app.md`,
 * "An element whose step has not come is absent". Without a workout it is inactive too, with that reason.
 */
export const HistoryAction = ({ workouts }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  return (
    <InactiveAction
      testID={EXERCISE_TEST_ID.History}
      icon={ICON.Trend}
      label={format(exerciseHistoryMessage(workouts))}
      reason={t(workouts === 0 ? MESSAGE_KEY.ExerciseHistoryNone : MESSAGE_KEY.ScreenStub)}
    />
  );
};
