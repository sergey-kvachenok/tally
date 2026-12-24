import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly label: string;
  /** What TalkBack says: the label alone does not name the row it stands in. */
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly testID: string;
};

/** The one action of a row, at its end. */
export const PillButton = ({ icon, label, accessibilityLabel, onPress, testID }: Props) => {
  const { theme } = useTheme();
  const { pill, border } = theme.layout;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      drawnHeight={pill.height}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: pill.gap,
        paddingHorizontal: pill.side,
        borderWidth: border,
        borderColor: theme.colors.text,
        borderRadius: theme.radii.chip,
      }}
    >
      <Icon name={icon} color={theme.colors.text} size="value" />
      <UiText size="small" weight="bold">
        {label}
      </UiText>
    </TapArea>
  );
};
