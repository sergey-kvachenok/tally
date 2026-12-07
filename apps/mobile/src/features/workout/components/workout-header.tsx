import { MESSAGE_KEY } from '@tally/shared/i18n';
import { memo } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineIndicator } from '@/components/offline-indicator';
import { TextButton, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { ElapsedClock } from './elapsed-clock';

type Props = {
  readonly title: string;
  readonly startedAt: string;
  readonly onBack: () => void;
  readonly onMenu: () => void;
};

/** "‹", the workout's name, its running time, the offline cloud and "⋯" (no tab bar). */
export const WorkoutHeader = memo(function WorkoutHeader({
  title,
  startedAt,
  onBack,
  onMenu,
}: Props) {
  useRenderProbe('WorkoutHeader');
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useMessages();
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
      <ElapsedClock startedAt={startedAt} />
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
});
