import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { CLOCK_TICK_MS } from '../constants';
import { useNow } from '../hooks/use-now';
import { elapsedSec, formatDuration } from '../lib/stopwatch';

/** The workout's running time in the header; its tick re-renders nothing else. */
export const ElapsedClock = ({ startedAt }: { readonly startedAt: string }) => {
  useRenderProbe('ElapsedClock');
  const { theme } = useTheme();
  const format = useFormatMessage();
  const time = formatDuration(elapsedSec(startedAt, useNow(CLOCK_TICK_MS)));
  return (
    <View
      accessible
      accessibilityLabel={format({ key: MESSAGE_KEY.WorkoutElapsed, params: { time } })}
      style={{ paddingHorizontal: theme.spacing.xs }}
    >
      <UiText size="body" weight="semiBold" tone="textSecondary" testID="workout-elapsed">
        {time}
      </UiText>
    </View>
  );
};
