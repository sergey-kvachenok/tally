import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly text: string;
  readonly testID: string;
  /** The room around it. */
  readonly style?: ViewStyle;
};

/** A box that says why a screen is not as usual; there is nothing to tap in it. */
export const InfoBox = ({ icon, text, testID, style }: Props) => {
  const { theme } = useTheme();
  const { infoBox } = theme.layout;
  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: infoBox.gap,
          paddingVertical: infoBox.vertical,
          paddingHorizontal: infoBox.side,
          borderRadius: theme.radii.button,
          backgroundColor: theme.colors.surface,
        },
        style,
      ]}
    >
      <Icon name={icon} color={theme.colors.text} size="boxed" />
      <UiText size="small" tone="textSecondary" style={{ flex: 1 }}>
        {text}
      </UiText>
    </View>
  );
};
