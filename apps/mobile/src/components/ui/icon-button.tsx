import { memo, useMemo } from 'react';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon, type IconName } from './icon';
import { TapArea } from './tap-area';
import type { TextTone } from './ui-text';

type Props = {
  readonly icon: IconName;
  /** What TalkBack / VoiceOver read: the icon itself says nothing. */
  readonly accessibilityLabel: string;
  readonly testID: string;
  readonly onPress: () => void;
  readonly tone?: TextTone;
};

/** An action whose meaning the icon carries alone (‹, ⋯, ✕, trash): 48 dp zone. */
export const IconButton = memo(function IconButton({
  icon,
  accessibilityLabel,
  testID,
  onPress,
  tone = 'text',
}: Props) {
  const { theme } = useTheme();
  const style = useMemo(
    () => ({ alignItems: 'center' as const, paddingHorizontal: theme.spacing.sm }),
    [theme],
  );
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={style}
    >
      <Icon name={icon} color={theme.colors[tone]} />
    </TapArea>
  );
});
