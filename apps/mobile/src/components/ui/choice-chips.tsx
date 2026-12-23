import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Chip, type ChipPlace } from './chip';

export type Choice<T extends string> = { readonly value: T; readonly label: string };

type Props<T extends string> = {
  readonly choices: readonly Choice<T>[];
  /** Null when none is; a list when several may be. */
  readonly selected: T | null | readonly T[];
  /** Any tap on a chip, the chosen one included. */
  readonly onChoose: (value: T) => void;
  /** One more chip after them. */
  readonly children?: ReactNode;
  readonly place?: ChipPlace;
  readonly testID: string;
};

/** The chips of one choice, wrapped onto as many lines as they need. */
export const ChoiceChips = <T extends string>({
  choices,
  selected,
  onChoose,
  children,
  place = 'row',
  testID,
}: Props<T>) => {
  const { theme } = useTheme();
  const isMany = Array.isArray(selected);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.layout.chip[place].gap }}>
      {choices.map(({ value, label }) => (
        <Chip
          key={value}
          testID={`${testID}-${value}`}
          label={label}
          selected={isMany ? selected.includes(value) : value === selected}
          isOneOfMany={isMany}
          place={place}
          onPress={() => {
            onChoose(value);
          }}
        />
      ))}
      {children}
    </View>
  );
};
