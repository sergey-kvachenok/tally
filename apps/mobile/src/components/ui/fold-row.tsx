import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly title: string;
  /** The current value, shown while the row is folded. */
  readonly value: string;
  readonly isOpen: boolean;
  /** A tap on the value opens the row, a tap on the title of an open one folds it. */
  readonly onToggle: () => void;
  /** The last row of its group has no line under it. */
  readonly isLast?: boolean;
  /** Explains the choice, under it. */
  readonly hint?: string;
  /** What an open row shows between its title and its hint. */
  readonly children: ReactNode;
  readonly testID: string;
};

/**
 * A rarely changed value folded into one row "title, chip with the value"; open, it shows its
 * choices. Which one row of a screen is open is the caller's.
 */
export const FoldRow = ({
  title,
  value,
  isOpen,
  onToggle,
  isLast = false,
  hint,
  children,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { row, foldChip, chip, border, hairline } = theme.layout;
  const c = theme.colors;
  const line = { borderBottomWidth: isLast ? 0 : hairline, borderBottomColor: c.line };
  if (isOpen)
    return (
      <View testID={testID} style={[line, { gap: row.gap, paddingVertical: row.openPadding }]}>
        <TapArea
          testID={`${testID}-toggle`}
          accessibilityLabel={title}
          accessibilityState={{ expanded: true }}
          onPress={onToggle}
          drawnHeight={theme.type.body.size * theme.type.body.line}
          // Up to the row above, and halfway to the controls under the title.
          room={{ top: row.openPadding, bottom: row.gap / 2 }}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <UiText weight="semiBold" style={{ flexShrink: 1 }}>
            {title}
          </UiText>
          <Icon name={ICON.Fold} color={c.textSecondary} small />
        </TapArea>
        {children}
        {hint === undefined ? null : (
          <UiText size="caption" tone="textSecondary">
            {hint}
          </UiText>
        )}
      </View>
    );
  return (
    <View
      testID={testID}
      style={[
        line,
        {
          flexDirection: 'row',
          // With a large system font a long value goes under its title.
          flexWrap: 'wrap',
          alignContent: 'center',
          alignItems: 'center',
          gap: row.gap,
          minHeight: row.minHeight,
          paddingVertical: row.gap,
        },
      ]}
    >
      <UiText weight="semiBold" style={{ flexGrow: 1, flexShrink: 1 }}>
        {title}
      </UiText>
      <TapArea
        testID={`${testID}-toggle`}
        accessibilityLabel={`${title}: ${value}`}
        accessibilityState={{ expanded: false }}
        onPress={onToggle}
        drawnHeight={chip.height}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: foldChip.gap,
          paddingLeft: foldChip.left,
          paddingRight: foldChip.right,
          borderWidth: border,
          borderColor: c.line,
          borderRadius: theme.radii.chip,
        }}
      >
        <UiText size="caption" weight="bold">
          {value}
        </UiText>
        <Icon name={ICON.Unfold} color={c.textSecondary} small />
      </TapArea>
    </View>
  );
};
