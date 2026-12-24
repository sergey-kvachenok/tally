import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { UiText } from '@/components/ui';
import { formatRunningTime } from '@/lib/number-entry/minutes-seconds';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { useSecondsSince } from '../hooks/use-seconds-since';

/** How long the workout runs. A tick renders only this. */
export const WorkoutClock = ({ startedAt }: { readonly startedAt: string }) => {
  useRenderProbe('WorkoutClock');
  return (
    <UiText testID={WORKOUT_TEST_ID.Clock} weight="heading" tone="textSecondary">
      {formatRunningTime(useSecondsSince(startedAt))}
    </UiText>
  );
};
