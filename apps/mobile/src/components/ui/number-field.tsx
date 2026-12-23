import {
  type KeyboardTypeOptions,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { useFocusedField } from './focused-field';

type Props = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  /** Shown while the field is empty. */
  readonly placeholder: string;
  /** Takes what is typed when the field is left (useFocusedField). */
  readonly onLeave: () => boolean;
  readonly keyboardType: KeyboardTypeOptions;
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/** A number typed in place: plain text until it is touched, underlined while it is typed. */
export const NumberField = ({
  value,
  onChangeText,
  placeholder,
  onLeave,
  keyboardType,
  accessibilityLabel,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { input, isFocused, onFocus, onBlur } = useFocusedField(onLeave);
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
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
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
