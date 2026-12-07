import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type ReactNode, useState } from 'react';
import { TextInput, View } from 'react-native';

import { StepperButton, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

/** Longer numbers take the compact size so they never run under the ± buttons. */
const COMPACT_FROM = 4;

type Props = {
  /** The typed value as shown (''), or the placeholder (grey) when nothing is typed. */
  readonly value: string;
  readonly placeholder: string;
  readonly field: string;
  readonly testID: string;
  readonly onStep: (direction: 1 | -1) => void;
  /** The typed text on "Done" or a tap outside; the caller parses it (dot and comma equal). */
  readonly onSubmit: (text: string) => void;
  /** Under the number: the unit ("кг", tap = step panel) or a hint. */
  readonly label?: ReactNode;
};

/** − value +: 52 dp steppers, the number large; a tap on the number opens the keyboard. */
export const ValueStepper = ({
  value,
  placeholder,
  field,
  testID,
  onStep,
  onSubmit,
  label,
}: Props) => {
  const { theme } = useTheme();
  const format = useFormatMessage();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text !== null) onSubmit(text);
    setText(null);
  };
  const shown = value === '' ? placeholder : value;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
      <StepperButton
        glyph="−"
        testID={`${testID}-down`}
        accessibilityLabel={format({ key: MESSAGE_KEY.StepDown, params: { field } })}
        onStep={() => {
          onStep(-1);
        }}
      />
      <View style={{ flex: 1, alignItems: 'center' }}>
        {text !== null ? (
          <TextInput
            testID={`${testID}-input`}
            autoFocus
            accessibilityLabel={field}
            keyboardType="decimal-pad"
            returnKeyType="done"
            placeholder={placeholder}
            placeholderTextColor={theme.colors.textSecondary}
            value={text}
            onChangeText={setText}
            onSubmitEditing={commit}
            onBlur={commit}
            style={{
              minWidth: theme.touch.actionDp * 2,
              textAlign: 'center',
              color: theme.colors.text,
              fontFamily: theme.fonts.numbers,
              fontSize: theme.type.number,
              borderBottomWidth: theme.layout.focusLine,
              borderBottomColor: theme.colors.accent,
            }}
          />
        ) : (
          <TapArea
            testID={`${testID}-value`}
            accessibilityLabel={`${field} ${shown}`}
            onPress={() => {
              setText(value);
            }}
          >
            <UiText
              size={shown.length > COMPACT_FROM ? 'numberCompact' : 'number'}
              weight="numbers"
              tone={value === '' ? 'textSecondary' : 'text'}
              center
            >
              {shown === '' ? '—' : shown}
            </UiText>
          </TapArea>
        )}
        {label}
      </View>
      <StepperButton
        glyph="+"
        testID={`${testID}-up`}
        accessibilityLabel={format({ key: MESSAGE_KEY.StepUp, params: { field } })}
        onStep={() => {
          onStep(1);
        }}
      />
    </View>
  );
};
