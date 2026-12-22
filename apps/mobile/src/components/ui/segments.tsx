import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';
import { useCells } from './use-cells';

export type Segment<T extends string> = {
  readonly value: T;
  readonly label: string;
  readonly icon: IconName;
};

type Props<T extends string> = {
  readonly segments: readonly Segment<T>[];
  readonly selected: T;
  /** Any tap on a segment, the chosen one included. */
  readonly onChoose: (value: T) => void;
  readonly testIdOf: (value: T) => string;
};

/** One choice in a bar of equal buttons, an icon over its label; the chosen one is filled. */
export const Segments = <T extends string>({
  segments,
  selected,
  onChoose,
  testIdOf,
}: Props<T>) => {
  const { theme } = useTheme();
  const { border, segments: bar } = theme.layout;
  const c = theme.colors;
  const { line, cell } = useCells({
    outside: 2 * (bar.side + border + bar.padding),
    gap: bar.gap,
    least: bar.least,
    most: segments.length,
    lastLine: 'fills',
  });
  return (
    <View
      style={{
        marginHorizontal: bar.side,
        marginBottom: bar.bottom,
        padding: bar.padding,
        borderWidth: border,
        borderColor: c.text,
        borderRadius: theme.radii.button,
      }}
    >
      <View style={line}>
        {segments.map(({ value, label, icon }) => {
          const isSelected = value === selected;
          return (
            <View key={value} style={cell}>
              <TapArea
                testID={testIdOf(value)}
                accessibilityLabel={label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onChoose(value);
                }}
                style={{
                  flexGrow: 1,
                  minHeight: bar.minHeight,
                  alignItems: 'center',
                  gap: bar.labelGap,
                  borderRadius: theme.radii.control,
                  backgroundColor: isSelected ? c.accent : undefined,
                }}
              >
                <Icon name={icon} color={isSelected ? c.onAccentIcon : c.textSecondary} />
                <UiText
                  size="segment"
                  weight="semiBold"
                  tone={isSelected ? 'onAccent' : 'textSecondary'}
                  style={{ textAlign: 'center' }}
                >
                  {label}
                </UiText>
              </TapArea>
            </View>
          );
        })}
      </View>
    </View>
  );
};
