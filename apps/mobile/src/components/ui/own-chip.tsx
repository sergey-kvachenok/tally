import { useState } from 'react';
import type { KeyboardTypeOptions } from 'react-native';

import { Chip } from './chip';
import { ChipField } from './chip-field';
import { useIsReadOnly } from './read-only';

type Props = {
  /** The own value there is; null: none. */
  readonly value: string | null;
  /** The chip's text while there is none. */
  readonly emptyLabel: string;
  /** What the value is, for TalkBack. */
  readonly label: string;
  readonly placeholder: string;
  readonly selected: boolean;
  /** The value there is, is chosen. */
  readonly onChoose: () => void;
  /** A typed text, empty for an emptied field; false when it is refused. */
  readonly onTyped: (text: string) => boolean;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly maxLength?: number;
  readonly width: 'narrow' | 'wide';
  readonly testID: string;
};

/**
 * The user's own value beside the offered ones: a tap chooses the one there is; without one, or on the
 * chosen one, the chip turns into a field.
 */
export const OwnChip = ({
  value,
  emptyLabel,
  label,
  selected,
  onChoose,
  onTyped,
  testID,
  ...field
}: Props) => {
  const [isTyped, setTyped] = useState(false);
  const isReadOnly = useIsReadOnly();
  if (isReadOnly && !selected) return null;
  if (isTyped)
    return (
      <ChipField
        {...field}
        testID={`${testID}-field`}
        label={label}
        initial={value ?? ''}
        onTyped={(text) => {
          setTyped(false);
          return onTyped(text);
        }}
      />
    );
  return (
    <Chip
      testID={testID}
      label={value ?? emptyLabel}
      accessibilityLabel={value === null ? label : `${label}: ${value}`}
      isOwn
      selected={selected}
      onPress={() => {
        if (value === null || selected) setTyped(true);
        else onChoose();
      }}
    />
  );
};
