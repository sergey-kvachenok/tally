import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

const LOOK = {
  accent: { ground: 'accent', text: 'onAccent' },
  /** What it does cannot be put back, or takes something away. */
  warning: { ground: 'warning', text: 'onWarning' },
  /** The way out beside the action: a border and no fill. */
  bordered: { ground: 'background', text: 'text' },
} as const;

type Props = {
  readonly label: string;
  /** What TalkBack says, when it is more than the label. */
  readonly accessibilityLabel?: string;
  readonly look?: keyof typeof LOOK;
  readonly onPress: () => void;
  /** It takes no tap: something it needs is missing. */
  readonly isInactive?: boolean;
  /** Around the label, when the button is not as wide as the screen. */
  readonly side?: number;
  readonly testID: string;
};

/** The one main action per screen, and the two of a sheet: ≥ 56 dp tall, under the thumb. */
export const PrimaryButton = ({
  label,
  accessibilityLabel = label,
  look = 'accent',
  onPress,
  isInactive = false,
  side,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { ground, text } = LOOK[look];
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={isInactive}
      style={{
        minHeight: theme.touch.actionDp,
        borderRadius: theme.radii.button,
        backgroundColor: isInactive ? theme.colors.surfaceRaised : theme.colors[ground],
        alignItems: 'center',
        paddingHorizontal: side ?? theme.spacing.lg,
        ...(look === 'bordered'
          ? { borderWidth: theme.layout.border, borderColor: theme.colors.text }
          : {}),
      }}
    >
      <UiText
        size="action"
        weight="bold"
        tone={isInactive ? 'textSecondary' : text}
        style={{ textAlign: 'center' }}
      >
        {label}
      </UiText>
    </TapArea>
  );
};
