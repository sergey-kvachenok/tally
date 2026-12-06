import { Text, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

/** Cloud with a combining long solidus: a text glyph until S3 draws the icon. */
const CROSSED_OUT_CLOUD = '☁︎̸';

type Props = {
  readonly visible: boolean;
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/** Small crossed-out cloud for the header: shown while changes are not on the server. */
export const OfflineCloud = ({ visible, accessibilityLabel, testID }: Props) => {
  const { theme } = useTheme();
  if (!visible) return null;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{
        minWidth: theme.touch.minDp,
        minHeight: theme.touch.minDp,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontFamily: theme.fonts.regular,
          fontSize: theme.type.title,
        }}
      >
        {CROSSED_OUT_CLOUD}
      </Text>
    </View>
  );
};
