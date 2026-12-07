import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineIndicator } from '@/components/offline-indicator';
import { TextButton, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { CLOCK_TICK_MS } from '../constants';
import { useNow } from '../hooks/use-now';
import { elapsedSec, formatDuration } from '../lib/stopwatch';

type Props = {
  readonly title: string;
  readonly startedAt: string;
  readonly onBack: () => void;
  readonly onMenu: () => void;
};

/** "‹", the workout's name, its running time, the offline cloud and "⋯" (no tab bar). */
export const WorkoutHeader = ({ title, startedAt, onBack, onMenu }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useMessages();
  const format = useFormatMessage();
  const time = formatDuration(elapsedSec(startedAt, useNow(CLOCK_TICK_MS)));
  return (
    <View
      testID="workout-header"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: insets.top + theme.spacing.xs,
        paddingHorizontal: theme.spacing.xs,
        backgroundColor: theme.colors.background,
      }}
    >
      <TextButton
        label="‹"
        glyph
        tone="text"
        testID="workout-back"
        accessibilityLabel={t(MESSAGE_KEY.WorkoutBack)}
        onPress={onBack}
      />
      <UiText size="title" weight="bold" lines={1} style={{ flex: 1 }}>
        {title}
      </UiText>
      <OfflineIndicator />
      <View
        accessible
        accessibilityLabel={format({ key: MESSAGE_KEY.WorkoutElapsed, params: { time } })}
        style={{ paddingHorizontal: theme.spacing.xs }}
      >
        <UiText size="body" weight="semiBold" tone="textSecondary" testID="workout-elapsed">
          {time}
        </UiText>
      </View>
      <TextButton
        label="⋯"
        glyph
        tone="text"
        testID="workout-menu"
        accessibilityLabel={t(MESSAGE_KEY.WorkoutMenu)}
        onPress={onMenu}
      />
    </View>
  );
};
