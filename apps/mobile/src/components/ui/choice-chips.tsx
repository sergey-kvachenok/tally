import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Chip } from './chip';

export type Choice<T extends string> = { readonly value: T; readonly label: string };

type Props<T extends string> = {
  readonly choices: readonly Choice<T>[];
  /** Null when none is. */
  readonly selected: T | null;
  /** Any tap on a chip, the chosen one included. */
  readonly onChoose: (value: T) => void;
  /** One more chip after them. */
  readonly children?: ReactNode;
  readonly testID: string;
};

/** The chips of one choice, wrapped onto as many lines as they need. */
export const ChoiceChips = <T extends string>({
  choices,
  selected,
  onChoose,
  children,
  testID,
}: Props<T>) => {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.layout.chip.gap }}>
      {choices.map(({ value, label }) => (
        <Chip
          key={value}
          testID={`${testID}-${value}`}
          label={label}
          selected={value === selected}
          onPress={() => {
            onChoose(value);
          }}
        />
      ))}
      {children}
    </View>
  );
};
