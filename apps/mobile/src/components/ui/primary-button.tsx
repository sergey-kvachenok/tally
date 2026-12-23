import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  /** It takes no tap: something it needs is missing. */
  readonly isInactive?: boolean;
  readonly testID: string;
};

/** The one main action per screen: ≥ 56 dp tall, bottom of the screen, under the thumb. */
export const PrimaryButton = ({ label, onPress, isInactive = false, testID }: Props) => {
  const { theme } = useTheme();
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={isInactive}
      style={{
        minHeight: theme.touch.actionDp,
        borderRadius: theme.radii.button,
        backgroundColor: isInactive ? theme.colors.surfaceRaised : theme.colors.accent,
        alignItems: 'center',
        paddingHorizontal: theme.spacing.lg,
      }}
    >
      <UiText size="action" weight="bold" tone={isInactive ? 'textSecondary' : 'onAccent'}>
        {label}
      </UiText>
    </TapArea>
  );
};
