import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Keyboard, type KeyboardTypeOptions, TextInput, useWindowDimensions } from 'react-native';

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
  return (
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
        width: theme.layout.stepper.field * Math.max(fontScale, 1),
        // Beside the buttons of a narrow phone it takes what is left.
        flexShrink: 1,
        minWidth: 0,
        padding: 0,
        borderBottomWidth: theme.layout.border,
        borderBottomColor: isFocused ? theme.colors.text : 'transparent',
        color: theme.colors.text,
        fontFamily: theme.fonts.numbers,
        fontSize: theme.type.number.size,
        textAlign: 'center',
        includeFontPadding: false,
      }}
    />
  );
};
