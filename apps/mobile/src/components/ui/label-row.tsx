import type { ReactNode } from 'react';
import { type StyleProp, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** The control at the end of the row. */
  readonly children: ReactNode;
  /**
   * The least width a label of several words is broken into lines for, at the usual system font;
   * without it the control goes under any label it has no room beside.
   */
  readonly labelLeast?: number;
  readonly testID: string;
  readonly style?: StyleProp<ViewStyle>;
};

const SPACE = /\s/;

/** A row "label, control": with a large system font the control goes under its label. */
export const LabelRow = ({ label, children, labelLeast, testID, style }: Props) => {
  const { row } = useTheme().theme.layout;
  const { fontScale } = useWindowDimensions();
  const beside =
    labelLeast === undefined || fontScale > 1
      ? {}
      : SPACE.test(label)
        ? { flexBasis: labelLeast, minWidth: 0, marginRight: -row.labelInGap }
        : // One word is never broken: a longer one has the control under it. The least width takes
          // the same room as above, so all the rows of a set have their controls in one place.
          { minWidth: labelLeast - row.labelInGap };
  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignContent: 'center',
          alignItems: 'center',
          gap: row.gap,
          minHeight: row.minHeight,
          paddingVertical: row.gap,
        },
        style,
      ]}
    >
      {/* No flexShrink: Yoga takes the only child that both grows and shrinks for 0 wide, so the
          control would never wrap and would crush the label instead. */}
      <UiText weight="semiBold" style={{ flexGrow: 1, maxWidth: '100%', ...beside }}>
        {label}
      </UiText>
      {children}
    </View>
  );
};
