import { useRef, useState } from 'react';
import { type KeyboardTypeOptions, TextInput, useWindowDimensions } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { useFocusedField } from './focused-field';

type Props = {
  readonly initial: string;
  readonly label: string;
  readonly placeholder: string;
  /** The text once the field is left, called once; false when it is refused. */
  readonly onTyped: (text: string) => boolean;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly maxLength?: number;
  readonly width: 'narrow' | 'wide';
  readonly testID: string;
};

/** A chip turned into a field: it has the focus at once and lasts until it is left. */
export const ChipField = ({
  initial,
  label,
  placeholder,
  onTyped,
  keyboardType = 'default',
  maxLength,
  width,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [text, setText] = useState(initial);
  const isTaken = useRef(false);
  const { input, onFocus, onBlur } = useFocusedField(() => {
    if (isTaken.current) return true;
    isTaken.current = true;
    return onTyped(text.trim());
  });
  const { chip, chipField, border } = theme.layout;
  const scale = Math.max(fontScale, 1);
  // As high as its touch zone; the margins give back what the chips beside it do not take.
  const extra = Math.min(chip.row.gap / 2, (theme.touch.minDp - chip.row.height) / 2);
  return (
    <TextInput
      ref={input}
      testID={testID}
      accessibilityLabel={label}
      autoFocus
      value={text}
      onChangeText={setText}
      onFocus={onFocus}
      onBlur={onBlur}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.textSecondary}
      keyboardType={keyboardType}
      maxLength={maxLength}
      returnKeyType="done"
      hitSlop={{ top: extra, bottom: extra }}
      style={{
        width: chipField[width] * scale,
        maxWidth: '100%',
        height: chip.row.height * scale,
        paddingVertical: 0,
        paddingHorizontal: chip.row.side,
        borderWidth: border,
        borderColor: theme.colors.text,
        borderRadius: theme.radii.chip,
        color: theme.colors.text,
        fontFamily: theme.fonts.semiBold,
        fontSize: theme.type.caption.size,
        textAlign: width === 'narrow' ? 'center' : 'left',
        includeFontPadding: false,
        // The web preview's own focus ring.
        outlineStyle: 'solid',
        outlineWidth: 0,
      }}
    />
  );
};
