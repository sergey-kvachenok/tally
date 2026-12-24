import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { TextInput } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { GROWING_INPUT } from './growing-input';
import { useIsReadOnly } from './read-only';

type Props = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  /** What TalkBack says. */
  readonly label: string;
  readonly placeholder: string;
  readonly maxLength: number;
  /** The name of the form, in one paragraph; or a free text. */
  readonly look: 'title' | 'note';
  /** Typing begins at once, or when it turns true. */
  readonly autoFocus?: boolean;
  /** Enter in a title of one line: it is the caller's, and the typing goes on. */
  readonly onSubmit?: () => void;
  readonly testID: string;
};

const NEW_LINE = /\r?\n/g;

/** A bordered field, as high as its text or of one line. In a title Enter ends the typing or is the caller's, and there is no new line. */
export const TextField = ({
  value,
  onChangeText,
  label,
  placeholder,
  maxLength,
  look,
  autoFocus = false,
  onSubmit,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const isReadOnly = useIsReadOnly();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [isFocused, setFocused] = useState(false);
  const [startsFocused] = useState(autoFocus);
  useEffect(() => {
    if (autoFocus && !startsFocused) input.current?.focus();
  }, [autoFocus, startsFocused]);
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
      ref={input}
      testID={testID}
      accessibilityLabel={label}
      autoFocus={startsFocused}
      editable={!isReadOnly}
      multiline={onSubmit === undefined}
      submitBehavior={onSubmit !== undefined ? 'submit' : isTitle ? 'blurAndSubmit' : 'newline'}
      onSubmitEditing={onSubmit}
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
