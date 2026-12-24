import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly icon?: IconName;
  readonly label: string;
  /** What TalkBack says, when the label alone does not name the row it stands in. */
  readonly accessibilityLabel?: string;
  readonly onPress: () => void;
  readonly testID: string;
  /** The main action of its place. */
  readonly isFilled?: boolean;
};

/** The one action of a row or of a header, at its end. */
export const PillButton = ({
  icon,
  label,
  accessibilityLabel = label,
  onPress,
  testID,
  isFilled = false,
}: Props) => {
  const { theme } = useTheme();
  const { pill, border } = theme.layout;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      drawnHeight={pill.height}
      {...(isFilled ? {} : { pressedStyle: { backgroundColor: theme.colors.surface } })}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: pill.gap,
        paddingHorizontal: isFilled ? pill.filledSide : pill.side,
        borderWidth: isFilled ? 0 : border,
        borderColor: theme.colors.text,
        borderRadius: theme.radii.chip,
        backgroundColor: isFilled ? theme.colors.accent : undefined,
      }}
    >
      {icon === undefined ? null : <Icon name={icon} color={theme.colors.text} size="value" />}
      <UiText
        size={isFilled ? 'body' : 'small'}
        weight="bold"
        tone={isFilled ? 'onAccent' : 'text'}
      >
        {label}
      </UiText>
    </TapArea>
  );
};
