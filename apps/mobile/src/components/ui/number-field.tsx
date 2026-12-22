import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  type KeyboardTypeOptions,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  /** Leaving the field, by Enter too. */
  readonly onBlur: () => void;
  readonly keyboardType: KeyboardTypeOptions;
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/** A number typed in place: plain text until it is touched, underlined while it is typed. */
export const NumberField = ({
  value,
  onChangeText,
  onBlur,
  keyboardType,
  accessibilityLabel,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [isFocused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // Android hides the keyboard on Back and keeps the focus: the typed number is taken then too.
  useEffect(() => {
    if (!isFocused) return undefined;
    const hidden = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => {
      hidden.remove();
    };
  }, [isFocused]);
  const scale = Math.max(fontScale, 1);
  const { size } = theme.type.number;
  // The input is taller than its number, for the finger; the margins give that height back, so
  // the number, its underline and the row stay where they are.
  const extra = Math.max(0, (theme.touch.minDp - size * scale) / 2);
  const { border, stepper } = theme.layout;
  return (
    // Beside the buttons of a narrow phone the field takes what is left.
    <View
      style={{
        width: stepper.field * scale,
        flexShrink: 1,
        minWidth: 0,
        marginVertical: -extra,
      }}
    >
      <TextInput
        ref={input}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
          onBlur();
        }}
        keyboardType={keyboardType}
        returnKeyType="done"
        style={{
          width: '100%',
          padding: 0,
          paddingTop: extra,
          paddingBottom: extra + border,
          color: theme.colors.text,
          fontFamily: theme.fonts.numbers,
          fontSize: size,
          textAlign: 'center',
          includeFontPadding: false,
        }}
      />
      {isFocused ? (
        <View
          style={[
            styles.underline,
            { bottom: extra, height: border, backgroundColor: theme.colors.text },
          ]}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  underline: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
});
