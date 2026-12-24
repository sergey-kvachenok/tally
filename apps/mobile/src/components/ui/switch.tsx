import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import type { Choice } from './choice-chips';
import { useChoiceOpacity } from './read-only';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props<T extends string> = {
  /** What is chosen here, for TalkBack. */
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  readonly selected: T;
  readonly onChoose: (value: T) => void;
  readonly testID: string;
};

/** One of a few short names in one small bar; the chosen one is filled. */
export const Switch = <T extends string>({
  label,
  choices,
  selected,
  onChoose,
  testID,
}: Props<T>) => {
  const { theme } = useTheme();
  const { switch: bar, border } = theme.layout;
  const c = theme.colors;
  const opacityOf = useChoiceOpacity();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        padding: bar.padding,
        borderWidth: border,
        borderColor: c.text,
        borderRadius: bar.radius,
      }}
    >
      {choices.map(({ value, label: name }, index) => {
        const isSelected = value === selected;
        return (
          <TapArea
            key={value}
            testID={`${testID}-${value}`}
            accessibilityLabel={`${label}: ${name}`}
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              onChoose(value);
            }}
            drawnHeight={bar.option.height}
            // The zones of neighbours meet at their border.
            room={{
              ...(index === 0 ? {} : { left: 0 }),
              ...(index === choices.length - 1 ? {} : { right: 0 }),
            }}
            style={{
              minWidth: bar.option.minWidth,
              alignItems: 'center',
              paddingHorizontal: bar.option.side,
              borderRadius: bar.option.radius,
              backgroundColor: isSelected ? c.accent : undefined,
              opacity: opacityOf(isSelected),
            }}
          >
            <UiText size="small" weight="bold" tone={isSelected ? 'onAccent' : 'text'}>
              {name}
            </UiText>
          </TapArea>
        );
      })}
    </View>
  );
};
