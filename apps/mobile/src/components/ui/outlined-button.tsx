import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** What TalkBack says, when it is more than the label. */
  readonly accessibilityLabel?: string;
  readonly icon?: IconName;
  /** `warning`: what it does takes something away. */
  readonly tone?: 'text' | 'warning';
  /** Without it the button is inactive. */
  readonly onPress?: () => void;
  readonly testID: string;
};

/** An action beside the main one: a border and no fill, across its container. */
export const OutlinedButton = ({
  label,
  accessibilityLabel = label,
  icon,
  tone = 'text',
  onPress,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { outlinedButton, border } = theme.layout;
  const isInactive = onPress === undefined;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      {...(onPress === undefined ? {} : { onPress })}
      disabled={isInactive}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: outlinedButton.gap,
        minHeight: outlinedButton.minHeight,
        // None at the sides, as in the prototype: a long label with its icon still stands in one line.
        paddingVertical: theme.spacing.sm,
        borderWidth: border,
        borderColor: theme.colors[tone],
        borderRadius: theme.radii.button,
        opacity: isInactive ? theme.opacity.inactive : 1,
      }}
    >
      {icon === undefined ? null : <Icon name={icon} color={theme.colors[tone]} />}
      <UiText
        size="outlined"
        weight="bold"
        tone={tone}
        style={{ flexShrink: 1, textAlign: 'center' }}
      >
        {label}
      </UiText>
    </TapArea>
  );
};
