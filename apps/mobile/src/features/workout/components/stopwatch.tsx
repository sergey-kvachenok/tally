import { UiText } from '@/components/ui';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { CLOCK_TICK_MS } from '../constants';
import { useNow } from '../hooks/use-now';
import { elapsedSec, formatDuration } from '../lib/stopwatch';

/** The running time of a timed set; the only thing its tick re-renders. */
export const Stopwatch = ({
  startedAt,
  testID,
}: {
  readonly startedAt: string;
  readonly testID: string;
}) => {
  useRenderProbe('Stopwatch');
  const now = useNow(CLOCK_TICK_MS);
  return (
    <UiText size="display" weight="numbers" testID={testID}>
      {formatDuration(elapsedSec(startedAt, now))}
    </UiText>
  );
};
