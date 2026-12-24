import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { SteadyText, UiText } from '@/components/ui';
import { formatRunningTime } from '@/lib/number-entry/minutes-seconds';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { useSecondsSince } from '../hooks/use-seconds-since';

/** The widest time: 0 is the widest digit of every theme, and a forgotten workout runs past ten hours. */
const WIDEST = '00:00:00';

type Props = {
  readonly startedAt: string;
  /** Beside the title of a header, or on a line of its own. */
  readonly place: 'header' | 'line';
};

/** How long the workout runs. A tick renders only this, and in a header it moves nothing. */
export const WorkoutClock = ({ startedAt, place }: Props) => {
  useRenderProbe('WorkoutClock');
  const time = formatRunningTime(useSecondsSince(startedAt));
  const look = { testID: WORKOUT_TEST_ID.Clock, weight: 'heading', tone: 'textSecondary' } as const;
  return place === 'line' ? (
    <UiText {...look}>{time}</UiText>
  ) : (
    <SteadyText {...look} widest={WIDEST}>
      {time}
    </SteadyText>
  );
};
