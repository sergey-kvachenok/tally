import { type ReactNode, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  StyleSheet,
  TextInput,
  type ViewStyle,
} from 'react-native';

import { SCROLL_EVENT_MS } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { offsetToReveal } from './offset-to-reveal';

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
  /** The keyboard has taken its part of the screen: this much is left. */
  const reveal = (height: number) => {
    const content = scroll.current?.getInnerViewRef();
    if (!Keyboard.isVisible() || !content) return;
    TextInput.State.currentlyFocusedInput()?.measureLayout(content, (_x, top, _width, tall) => {
      const field = { top, bottom: top + tall };
      const y = offsetToReveal(field, { offset: offset.current, height }, theme.spacing.lg);
      if (y !== offset.current) scroll.current?.scrollTo({ y, animated: true });
    });
  };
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
          reveal(nativeEvent.layout.height);
        }}
      >
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({ fill: { flex: 1 } });
