import { useState } from 'react';
import { TextInput } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { GROWING_INPUT } from './growing-input';

type Props = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  /** What TalkBack says. */
  readonly label: string;
  readonly placeholder: string;
  readonly maxLength: number;
  /** The name of the form, in one paragraph; or a free text. */
  readonly look: 'title' | 'note';
  /** Typing begins at once. */
  readonly autoFocus?: boolean;
  readonly testID: string;
};

const NEW_LINE = /\r?\n/g;

/** A bordered field as high as its text. In a title Enter ends the typing, and there is no new line. */
export const TextField = ({
  value,
  onChangeText,
  label,
  placeholder,
  maxLength,
  look,
  autoFocus = false,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const [isFocused, setFocused] = useState(false);
  const { textField, border } = theme.layout;
  const c = theme.colors;
  const isTitle = look === 'title';
  const type = isTitle ? theme.type.fieldTitle : theme.type.fieldNote;
  const width = isTitle && isFocused ? textField.focusBorder : border;
  // The stronger border grows inwards.
  const inwards = width - border;
  const isEmpty = value === '';
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      autoFocus={autoFocus}
      multiline
      submitBehavior={isTitle ? 'blurAndSubmit' : 'newline'}
      returnKeyType={isTitle ? 'done' : 'default'}
      value={value}
      onChangeText={(text) => {
        onChangeText(isTitle ? text.replace(NEW_LINE, ' ') : text);
      }}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      maxLength={maxLength}
      placeholder={placeholder}
      placeholderTextColor={c.textSecondary}
      style={[
        {
          minHeight: textField[look].minHeight,
          paddingHorizontal: textField.side - inwards,
          paddingVertical: textField.padding - inwards,
          borderWidth: width,
          borderColor: isTitle || isFocused ? c.text : c.line,
          borderRadius: theme.radii.button,
          backgroundColor: c.background,
          color: c.text,
          fontFamily: isTitle && !isEmpty ? theme.fonts.bold : theme.fonts.regular,
          fontSize: type.size,
          lineHeight: type.size * type.line,
          textAlignVertical: 'top',
          includeFontPadding: false,
          // The web preview's own focus ring.
          outlineStyle: 'solid',
          outlineWidth: 0,
        },
        GROWING_INPUT,
      ]}
    />
  );
};
