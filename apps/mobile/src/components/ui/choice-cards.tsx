import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { ChoiceCard } from './choice-card';
import type { IconName } from './icon-shapes';
import { useCells } from './use-cells';

export type CardChoice<T extends string> = {
  readonly value: T;
  readonly testID: string;
  readonly icon: IconName;
  readonly name: string;
  readonly example: string;
};

type Props<T extends string> = {
  readonly choices: readonly CardChoice<T>[];
  readonly selected: T;
  /** Any tap on a card, the chosen one included. */
  readonly onChoose: (value: T) => void;
};

/** The cards of one choice in a form, as many in a line as fit. */
export const ChoiceCards = <T extends string>({ choices, selected, onChoose }: Props<T>) => {
  const { choiceCards, content } = useTheme().theme.layout;
  const { line, cell } = useCells({
    outside: 2 * content.side,
    gap: choiceCards.gap,
    least: choiceCards.least,
    most: choiceCards.inLine,
    lastLine: 'keeps',
  });
  return (
    <View style={line}>
      {choices.map(({ value, ...card }) => (
        <View key={value} style={cell}>
          <ChoiceCard
            {...card}
            selected={value === selected}
            onPress={() => {
              onChoose(value);
            }}
          />
        </View>
      ))}
    </View>
  );
};
