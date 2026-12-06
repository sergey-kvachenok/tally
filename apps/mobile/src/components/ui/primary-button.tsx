import { Pressable, Text } from 'react-native';

import { trackTap } from '@/lib/analytics/track-tap';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly accessibilityLabel?: string;
};

/**
 * The one main action per screen: ≥ 56 dp tall, bottom of the screen, under the thumb.
 * Every press logs a tap (LogUiEvent) with the button's testID as the element.
 */
export const PrimaryButton = ({ label, onPress, testID, accessibilityLabel }: Props) => {
  const { theme } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        trackTap(testID);
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: theme.touch.actionDp,
        borderRadius: theme.radii.button,
        backgroundColor: theme.colors.accent,
        opacity: pressed ? 0.85 : 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: theme.spacing.lg,
      })}
    >
      <Text
        style={{
          color: theme.colors.onAccent,
          fontFamily: theme.fonts.semiBold,
          fontSize: theme.type.body,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
};
