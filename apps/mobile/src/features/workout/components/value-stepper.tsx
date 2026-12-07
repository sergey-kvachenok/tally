import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type ReactNode, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { StepperButton, TapArea, UiText } from '@/components/ui';
import { HAPTIC } from '@/lib/haptics/haptic-kind';
import { haptic } from '@/lib/haptics/haptics';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { type NudgeDirection, nudge } from '../lib/stepper';

/** Longer numbers take the compact size so they never run under the ± buttons. */
const COMPACT_FROM = 4;

type Props = {
  /** The typed value (null = none: the placeholder shows in grey). */
  readonly value: number | null;
  readonly placeholder: number | null;
  readonly step: number;
  readonly field: string;
  readonly testID: string;
  readonly format: (value: number) => string;
  /** The typed text as a number (dot = comma); null = not a number (refused). */
  readonly parse: (text: string) => number | null;
  /** One SetDraft per gesture: a released ±, a tapped placeholder, a typed or cleared value. */
  readonly onCommit: (value: number | null) => void;
  /** Under the number: the unit ("кг", tap = step panel). */
  readonly label?: ReactNode;
};

/**
 * − value +: 52 dp steppers; while ± is held the number lives here and goes out once on
 * release (state-model.md: gesture frequency). Tap on a placeholder inserts it; tap on a value
 * opens the decimal keyboard; an emptied field brings the placeholder back.
 */
export const ValueStepper = ({
  value,
  placeholder,
  step,
  field,
  testID,
  format,
  parse,
  onCommit,
  label,
}: Props) => {
  const { theme } = useTheme();
  const fmt = useFormatMessage();
  const [held, setHeld] = useState<number | null>(null);
  const heldRef = useRef<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  const stepBy = (direction: NudgeDirection) => {
    heldRef.current = nudge(heldRef.current ?? value, placeholder, step, direction);
    setHeld(heldRef.current);
  };
  const release = () => {
    if (heldRef.current !== null) onCommit(heldRef.current);
    heldRef.current = null;
    setHeld(null);
  };
  const submit = () => {
    if (text === null) return;
    const trimmed = text.trim();
    const parsed = trimmed === '' ? null : parse(trimmed);
    if (trimmed === '' || parsed !== null) onCommit(parsed);
    setText(null);
  };
  const current = held ?? value;
  const shown =
    current === null ? (placeholder === null ? '—' : format(placeholder)) : format(current);
  const button = (direction: NudgeDirection) => (
    <StepperButton
      glyph={direction < 0 ? '−' : '+'}
      testID={`${testID}-${direction < 0 ? 'down' : 'up'}`}
      accessibilityLabel={fmt({
        key: direction < 0 ? MESSAGE_KEY.StepDown : MESSAGE_KEY.StepUp,
        params: { field },
      })}
      onPressStart={() => {
        haptic(HAPTIC.Light);
      }}
      onStep={() => {
        stepBy(direction);
      }}
      onRelease={release}
    />
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
      {button(-1)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        {text !== null ? (
          <TextInput
            testID={`${testID}-input`}
            autoFocus
            accessibilityLabel={field}
            keyboardType="decimal-pad"
            returnKeyType="done"
            placeholder={placeholder === null ? '' : format(placeholder)}
            placeholderTextColor={theme.colors.textSecondary}
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            onBlur={submit}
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
              if (current === null && placeholder !== null) onCommit(placeholder);
              else setText(current === null ? '' : format(current));
            }}
          >
            <UiText
              size={shown.length > COMPACT_FROM ? 'numberCompact' : 'number'}
              weight="numbers"
              tone={current === null ? 'textSecondary' : 'text'}
              center
            >
              {shown}
            </UiText>
          </TapArea>
        )}
        {label}
      </View>
      {button(1)}
    </View>
  );
};
