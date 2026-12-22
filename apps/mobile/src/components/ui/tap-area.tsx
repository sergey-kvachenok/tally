import type { ReactNode } from 'react';
import {
  type AccessibilityActionEvent,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

export type TapAreaProps = {
  readonly testID: string;
  readonly accessibilityLabel: string;
  readonly onPress?: () => void;
  readonly onLongPress?: () => void;
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  /** The finger that touched it went up, wherever it is by then. */
  readonly onTouchEnd?: () => void;
  /** The system took the touch away (a scroll began). */
  readonly onTouchCancel?: () => void;
  readonly accessibilityRole?: 'button' | 'checkbox' | 'tab' | 'adjustable';
  readonly accessibilityState?: {
    readonly selected?: boolean;
    readonly checked?: boolean;
    readonly disabled?: boolean;
    readonly expanded?: boolean;
  };
  readonly accessibilityActions?: readonly { readonly name: string; readonly label: string }[];
  readonly onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  /**
   * The drawn height of a control smaller than its touch zone: the zone grows around it by
   * `hitSlop` and moves nothing.
   */
  readonly drawnHeight?: number;
  /** The least touch zone; `touch.minDp` unless the control is an action. */
  readonly touchDp?: number;
  /** The look while pressed, when it is not the common one. */
  readonly pressedStyle?: ViewStyle;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
};

/**
 * Every tappable thing: a TalkBack label, a testID and the pressed look. The touch zone is at
 * least `touch.minDp`; callers size bigger actions.
 */
export const TapArea = ({
  testID,
  style,
  drawnHeight,
  touchDp,
  pressedStyle,
  children,
  ...rest
}: TapAreaProps) => {
  const { theme } = useTheme();
  const zone = touchDp ?? theme.touch.minDp;
  const drawn = drawnHeight ?? zone;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      {...rest}
      hitSlop={Math.max(0, (zone - drawn) / 2)}
      style={({ pressed }) => [
        {
          minHeight: drawn,
          minWidth: drawnHeight === undefined ? zone : 0,
          justifyContent: 'center',
        },
        style,
        pressed ? (pressedStyle ?? { opacity: theme.opacity.pressed }) : null,
      ]}
    >
      {children}
    </Pressable>
  );
};
