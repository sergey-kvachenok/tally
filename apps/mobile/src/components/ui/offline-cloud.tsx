import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly visible: boolean;
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/**
 * Small crossed-out cloud in the header while changes are not on the server: two puffs on a
 * flat base, struck through by one diagonal line, in the secondary text colour (quiet, not an
 * alarm). Drawn from views so it needs no icon font.
 */
export const OfflineCloud = ({ visible, accessibilityLabel, testID }: Props) => {
  const { theme } = useTheme();
  if (!visible) return null;
  const { width, height, stroke } = theme.layout.cloud;
  const color = theme.colors.textSecondary;
  const outline = { borderWidth: stroke, borderColor: color, position: 'absolute' } as const;
  const puff = height * 0.62;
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
      <View style={{ width, height }}>
        <View
          style={{
            ...outline,
            left: 0,
            bottom: 0,
            width,
            height: height * 0.55,
            borderRadius: height,
          }}
        />
        <View
          style={{
            ...outline,
            left: width * 0.12,
            top: height * 0.12,
            width: puff,
            height: puff,
            borderRadius: puff,
            borderBottomColor: 'transparent',
          }}
        />
        <View
          style={{
            ...outline,
            right: width * 0.12,
            top: 0,
            width: puff * 1.1,
            height: puff * 1.1,
            borderRadius: puff,
            borderBottomColor: 'transparent',
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: -stroke,
            top: height / 2 - stroke / 2,
            width: width + stroke * 2,
            height: stroke,
            backgroundColor: color,
            transform: [{ rotate: '-35deg' }],
          }}
        />
      </View>
    </View>
  );
};
