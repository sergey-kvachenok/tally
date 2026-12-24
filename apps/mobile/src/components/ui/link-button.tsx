import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** After the label. */
  readonly icon: IconName;
  readonly onPress: () => void;
  readonly testID: string;
};

/** A small action in words, at the end of the line over a list. */
export const LinkButton = ({ label, icon, onPress, testID }: Props) => {
  const { theme } = useTheme();
  const { linkButton } = theme.layout;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      drawnHeight={linkButton.height}
      // Under it the first row of the list begins.
      room={{ bottom: linkButton.bottom }}
      style={{
        alignSelf: 'flex-end',
        flexDirection: 'row',
        alignItems: 'center',
        gap: linkButton.gap,
        paddingHorizontal: linkButton.side,
        marginTop: linkButton.top,
        marginBottom: linkButton.bottom,
      }}
    >
      <UiText size="caption" weight="bold" tone="textSecondary">
        {label}
      </UiText>
      <Icon name={icon} color={theme.colors.textSecondary} size="value" />
    </TapArea>
  );
};
