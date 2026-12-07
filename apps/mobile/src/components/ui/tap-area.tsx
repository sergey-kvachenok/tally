import type { ReactNode } from 'react';
import {
  type AccessibilityActionEvent,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { trackTap } from '@/lib/analytics/track-tap';
import { useTheme } from '@/lib/theme/use-theme';

export type TapAreaProps = {
  readonly testID: string;
  readonly accessibilityLabel: string;
  readonly onPress?: () => void;
  readonly onLongPress?: () => void;
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  readonly accessibilityRole?: 'button' | 'checkbox' | 'tab' | 'adjustable';
  readonly accessibilityState?: {
    readonly selected?: boolean;
    readonly checked?: boolean;
    readonly disabled?: boolean;
  };
  readonly accessibilityActions?: readonly { readonly name: string; readonly label: string }[];
  readonly onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
};

/**
 * Every tappable thing: a TalkBack label, a testID, a tap event (LogUiEvent) and the pressed
 * look. The touch zone is at least 48 dp; callers size bigger actions.
 */
export const TapArea = ({
  testID,
  onPress,
  onLongPress,
  style,
  children,
  ...rest
}: TapAreaProps) => {
  const { theme } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      {...rest}
      {...(onPress === undefined
        ? {}
        : {
            onPress: () => {
              trackTap(testID);
              onPress();
            },
          })}
      {...(onLongPress === undefined
        ? {}
        : {
            onLongPress: () => {
              trackTap(`${testID}-long`);
              onLongPress();
            },
          })}
      style={({ pressed }) => [
        { minHeight: theme.touch.minDp, minWidth: theme.touch.minDp, justifyContent: 'center' },
        style,
        pressed ? { opacity: theme.opacity.pressed } : null,
      ]}
    >
      {children}
    </Pressable>
  );
};
