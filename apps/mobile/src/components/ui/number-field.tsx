import {
  type KeyboardTypeOptions,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { useFocusedField } from './focused-field';
import { OneLine } from './one-line';
import { useIsReadOnly } from './read-only';
import { useFittedSize } from './use-fitted-size';
import { useIndent } from './use-indent';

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

/**
 * A number typed in place: plain text until it is touched, underlined while it is typed. One wider than
 * the field is drawn smaller; the field stays as it is.
 */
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
  const isReadOnly = useIsReadOnly();
  const { input, isFocused, onFocus, onBlur } = useFocusedField(onLeave);
  const scale = Math.max(fontScale, 1);
  const { size: full } = theme.type.number;
  const shown = value === '' ? placeholder : value;
  const { size, place, line, onLayout, onLineLayout, of } = useFittedSize(shown, full);
  // On Android a centred field of one line can scroll sideways, whatever it holds, and so it keeps every
  // swipe that begins on it from the screen (ReactEditText, `onTouchEvent`). So the number is centred by the
  // room before it, and by `textAlign` only while it is typed: each digit would move a frame late otherwise.
  const { indent, onIndentLayout } = useIndent(of, line, place);
  // The input is taller than its number, for the finger; the margins give that height back, so
  // the number, its underline and the row stay where they are.
  const extra = Math.max(0, (theme.touch.minDp - full * scale) / 2);
  const { border, stepper } = theme.layout;
  const font = { fontFamily: theme.fonts.numbers, includeFontPadding: false };
  const padding = { padding: 0, paddingTop: extra, paddingBottom: extra + border };
  return (
    // Beside the buttons of a narrow phone the field takes what is left.
    <View
      ref={place}
      onLayout={onLayout}
      style={{
        flexDirection: 'row',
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
        editable={!isReadOnly}
        onChangeText={onChangeText}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={isReadOnly ? theme.colors.text : theme.colors.textSecondary}
        keyboardType={keyboardType}
        returnKeyType="done"
        style={{
          ...font,
          ...padding,
          paddingLeft: isFocused ? 0 : indent,
          width: '100%',
          color: theme.colors.text,
          fontSize: size,
          textAlign: isFocused ? 'center' : 'left',
          textAlignVertical: 'center',
        }}
      />
      {/* A field cannot tell how wide its text is: the same text beside it, not seen, does. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.unseen}>
        <OneLine
          ref={line}
          onLayout={() => {
            onLineLayout();
            onIndentLayout();
          }}
        >
          <Text style={{ ...font, fontSize: size }}>{shown}</Text>
        </OneLine>
      </View>
      {size === full ? null : (
        // As high as the number at its full size.
        <Text aria-hidden style={{ ...font, ...padding, width: 0, fontSize: full }}>
          {' '}
        </Text>
      )}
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
  unseen: { position: 'absolute', width: 0, height: 0, overflow: 'hidden', opacity: 0 },
  underline: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
});
