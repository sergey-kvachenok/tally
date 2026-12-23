import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, SET_TIMER_MODE, type SetTimerMode } from '@tally/shared/model';

import { ChoiceCards, Hint, ICON, Section } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { formatMinutesSeconds } from '@/lib/number-entry/minutes-seconds';

import { TIMER_EXAMPLE } from '../constants';

type Props = {
  readonly selected: SetTimerMode;
  /** The planned time of the first set; null while it is empty. */
  readonly plannedSec: number | null;
  readonly onChoose: (mode: SetTimerMode) => void;
};

/** «Таймер подхода»: what happens at 0, on the example of the first set. */
export const TimerSection = ({ selected, plannedSec, onChoose }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const planned = plannedSec ?? TIMER_EXAMPLE.plannedSec;
  const inTime = (seconds: number) => ({ time: formatMinutesSeconds(seconds) });
  return (
    <Section title={t(MESSAGE_KEY.SetTimer)}>
      <ChoiceCards
        choices={[
          {
            value: SET_TIMER_MODE.Planned,
            testID: EXERCISE_TEST_ID.timer(SET_TIMER_MODE.Planned),
            icon: ICON.Stopwatch,
            name: t(MESSAGE_KEY.TimerPlanned),
            example: format({ key: MESSAGE_KEY.TimerPlannedExample, params: inTime(planned) }),
          },
          {
            value: SET_TIMER_MODE.UntilStopped,
            testID: EXERCISE_TEST_ID.timer(SET_TIMER_MODE.UntilStopped),
            icon: ICON.Bolt,
            name: t(MESSAGE_KEY.TimerUntilStopped),
            example: format({
              key: MESSAGE_KEY.TimerUntilStoppedExample,
              params: inTime(planned + TIMER_EXAMPLE.overSec),
            }),
          },
        ]}
        selected={selected}
        onChoose={onChoose}
      />
      <Hint>{t(MESSAGE_KEY.TimerHint)}</Hint>
    </Section>
  );
};
