import type { ReactNode } from 'react';
import {
  type AccessibilityActionEvent,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { useIsReadOnly } from './read-only';
import { touchGrowth, type TouchRoom } from './touch-growth';

export type TapAreaProps = {
  readonly testID: string;
  readonly accessibilityLabel: string;
  readonly onPress?: () => void;
  readonly onLongPress?: () => void;
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  readonly onTouchStart?: () => void;
  /** The finger that touched it went up, wherever it is by then. */
  readonly onTouchEnd?: () => void;
  /** The system took the touch away (a scroll began). */
  readonly onTouchCancel?: () => void;
  readonly accessibilityRole?: 'button' | 'checkbox' | 'tab' | 'adjustable' | 'menuitem';
  readonly accessibilityState?: {
    readonly selected?: boolean;
    readonly checked?: boolean;
    readonly expanded?: boolean;
  };
  /** It takes no tap, and TalkBack says so. */
  readonly disabled?: boolean;
  readonly accessibilityActions?: readonly { readonly name: string; readonly label: string }[];
  readonly onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  /**
   * The drawn height of a control smaller than its touch zone: the zone grows around it by
   * `hitSlop` and moves nothing.
   */
  readonly drawnHeight?: number;
  /**
   * How far the zone may grow on a side where another control is near, so that the two zones do
   * not overlap. What one of top and bottom has no room for goes to the other, if its room is named too;
   * without that the zone ends below the least one.
   */
  readonly room?: TouchRoom & { readonly right?: number; readonly left?: number };
  /** The least touch zone; `touch.minDp` unless the control is an action. */
  readonly touchDp?: number;
  /** The look while pressed, when it is not the common one. */
  readonly pressedStyle?: ViewStyle;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
};

/**
 * Every tappable thing: a TalkBack label, a testID and the pressed look. The touch zone is at
 * least `touch.minDp`, unless `room` leaves less; callers size bigger actions.
 */
export const TapArea = ({
  testID,
  style,
  drawnHeight,
  room = {},
  touchDp,
  pressedStyle,
  children,
  disabled = false,
  ...rest
}: TapAreaProps) => {
  const isReadOnly = useIsReadOnly();
  const { theme } = useTheme();
  const zone = touchDp ?? theme.touch.minDp;
  const drawn = drawnHeight ?? zone;
  const missing = Math.max(0, zone - drawn);
  const aside = missing / 2;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      {...rest}
      disabled={disabled || isReadOnly}
      // The same state for react-native-web, which knows no `accessibilityState`.
      aria-selected={rest.accessibilityState?.selected}
      aria-checked={rest.accessibilityState?.checked}
      aria-expanded={rest.accessibilityState?.expanded}
      hitSlop={{
        ...touchGrowth(missing, room),
        right: Math.min(aside, room.right ?? aside),
        left: Math.min(aside, room.left ?? aside),
      }}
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
