import { type ComponentRef, type ReactNode, useCallback, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  StyleSheet,
  TextInput,
  type View,
  type ViewStyle,
} from 'react-native';

import { SCROLL_EVENT_MS } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { offsetToReveal } from './offset-to-reveal';
import { useIsMotionReduced } from './reduced-motion';
import { RevealContext } from './use-reveal';

type Measured = Pick<ComponentRef<typeof View>, 'measureLayout'>;

type Props = {
  readonly children: ReactNode;
  readonly contentContainerStyle: StyleProp<ViewStyle>;
  /** Stays under what scrolls, and above the keyboard. */
  readonly footer?: ReactNode;
};

/** What scrolls under a screen's header; the field being typed in stays above the keyboard. */
export const FormScroll = ({ children, contentContainerStyle, footer }: Props) => {
  const { theme } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const isMotionReduced = useIsMotionReduced();
  const show = useCallback((shown: Measured, margin: number, animated: boolean) => {
    const content = scroll.current?.getInnerViewRef();
    if (!content) return;
    shown.measureLayout(content, (_x, top, _width, tall) => {
      const at = { offset: offset.current, height: viewport.current };
      const y = offsetToReveal({ top, bottom: top + tall }, at, margin);
      if (y !== offset.current) scroll.current?.scrollTo({ y, animated });
    });
  }, []);
  const reveal = useCallback(
    (shown: Measured) => {
      show(shown, 0, isMotionReduced === false);
    },
    [show, isMotionReduced],
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView
        ref={scroll}
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={SCROLL_EVENT_MS}
        onScroll={({ nativeEvent }) => {
          offset.current = nativeEvent.contentOffset.y;
        }}
        onLayout={({ nativeEvent }) => {
          viewport.current = nativeEvent.layout.height;
          // The keyboard has taken its part of the screen: this much is left.
          const field = Keyboard.isVisible() ? TextInput.State.currentlyFocusedInput() : null;
          if (field) show(field, theme.spacing.lg, true);
        }}
      >
        <RevealContext value={reveal}>{children}</RevealContext>
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({ fill: { flex: 1 } });
