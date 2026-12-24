import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { TapCard, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { WorkoutClock } from './workout-clock';

type Props = { readonly startedAt: string; readonly onPress: () => void };

/** «Идёт тренировка» on «Сегодня» (requirements 5.1): its time, and the way back to it. */
export const RunningCard = ({ startedAt, onPress }: Props) => {
  useRenderProbe('RunningCard');
  const t = useMessages();
  const running = t(MESSAGE_KEY.WorkoutRunning);
  const name = t(MESSAGE_KEY.WorkoutUntitled);
  const label = t(MESSAGE_KEY.Continue);
  return (
    <TapCard
      testID={WORKOUT_TEST_ID.Running}
      label={label}
      accessibilityLabel={`${running}. ${name}. ${label}`}
      onPress={onPress}
    >
      <UiText size="caption" weight="bold" tone="textSecondary">
        {running}
      </UiText>
      <UiText size="running" weight="heading">
        {name}
      </UiText>
      <WorkoutClock startedAt={startedAt} place="line" />
    </TapCard>
  );
};
