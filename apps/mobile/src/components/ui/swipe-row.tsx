import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly children: ReactNode;
  /** The revealed button ("Skip", "Delete"): the swipe itself changes nothing. */
  readonly actionLabel: string;
  readonly onAction: () => void;
  readonly testID: string;
  /** The open button closes by itself after this long (requirements: 3 s). */
  readonly autoCloseMs: number;
  /** Distance a leftward swipe must travel to open. */
  readonly openDistance: number;
};

/** A row that a left swipe slides open onto one button; a tap on it acts, nothing else does. */
export const SwipeRow = ({
  children,
  actionLabel,
  onAction,
  testID,
  autoCloseMs,
  openDistance,
}: Props) => {
  const { theme } = useTheme();
  const width = theme.layout.swipeActionWidth;
  const [shift] = useState(() => new Animated.Value(0));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    Animated.timing(shift, {
      toValue: open ? -width : 0,
      duration: 150,
      useNativeDriver: false,
    }).start();
    if (!open) return undefined;
    const timer = setTimeout(() => {
      setOpen(false);
    }, autoCloseMs);
    return () => {
      clearTimeout(timer);
    };
  }, [open, shift, width, autoCloseMs]);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > Math.abs(g.dy) * 2 && Math.abs(g.dx) > 8,
        onPanResponderRelease: (_e, g) => {
          setOpen(g.dx < -openDistance);
        },
        onPanResponderTerminate: () => {
          setOpen(false);
        },
      }),
    [openDistance],
  );
  return (
    <View style={{ borderRadius: theme.radii.card, overflow: 'hidden' }}>
      {open ? (
        <View
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width,
            backgroundColor: theme.colors.surfaceRaised,
          }}
        >
          <TapArea
            testID={`${testID}-action`}
            accessibilityLabel={actionLabel}
            onPress={() => {
              setOpen(false);
              onAction();
            }}
            style={{ flex: 1, alignItems: 'center' }}
          >
            <UiText size="body" weight="semiBold" tone="warning">
              {actionLabel}
            </UiText>
          </TapArea>
        </View>
      ) : null}
      <Animated.View
        {...responder.panHandlers}
        accessibilityActions={[{ name: 'activate', label: actionLabel }]}
        onAccessibilityAction={onAction}
        style={{ transform: [{ translateX: shift }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
};
