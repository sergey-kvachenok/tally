import { memo, useMemo } from 'react';
import { TextInput } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

// The one text input of the app (lint: TextInput only in components/ui): a search line, a
// multi-line note, or a centred number with the decimal keyboard. Sizes and colours from the
// theme; the caller gives the label TalkBack reads.

export const TEXT_FIELD = { Search: 'search', Note: 'note', Number: 'number' } as const;
export type TextFieldVariant = (typeof TEXT_FIELD)[keyof typeof TEXT_FIELD];

type Props = {
  readonly variant: TextFieldVariant;
  readonly testID: string;
  readonly accessibilityLabel: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder?: string;
  readonly maxLength?: number;
  readonly autoFocus?: boolean;
  readonly onSubmit?: () => void;
};

const useFieldStyle = (variant: TextFieldVariant) => {
  const { theme } = useTheme();
  return useMemo(() => {
    const base = { color: theme.colors.text, fontSize: theme.type.body };
    const boxed = {
      ...base,
      borderRadius: theme.radii.button,
      backgroundColor: theme.colors.surface,
    };
    if (variant === TEXT_FIELD.Number)
      return {
        minWidth: theme.touch.actionDp * 2,
        textAlign: 'center' as const,
        color: theme.colors.text,
        fontFamily: theme.fonts.numbers,
        fontSize: theme.type.number,
        borderBottomWidth: theme.layout.focusLine,
        borderBottomColor: theme.colors.accent,
      };
    if (variant === TEXT_FIELD.Note)
      return {
        ...boxed,
        minHeight: theme.touch.actionDp * 2,
        marginVertical: theme.spacing.sm,
        padding: theme.spacing.md,
        fontFamily: theme.fonts.regular,
        textAlignVertical: 'top' as const,
      };
    return {
      ...boxed,
      minHeight: theme.touch.minDp,
      paddingHorizontal: theme.spacing.md,
      fontFamily: theme.fonts.medium,
    };
  }, [theme, variant]);
};

export const TextField = memo(function TextField({
  variant,
  testID,
  accessibilityLabel,
  value,
  onChangeText,
  placeholder,
  maxLength,
  autoFocus = true,
  onSubmit,
}: Props) {
  const { theme } = useTheme();
  const style = useFieldStyle(variant);
  const number = variant === TEXT_FIELD.Number;
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.textSecondary}
      maxLength={maxLength}
      autoFocus={autoFocus}
      multiline={variant === TEXT_FIELD.Note}
      keyboardType={number ? 'decimal-pad' : 'default'}
      returnKeyType={number ? 'done' : 'default'}
      onSubmitEditing={onSubmit}
      onBlur={number ? onSubmit : undefined}
      style={style}
    />
  );
});
