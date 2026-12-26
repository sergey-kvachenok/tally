import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { BrokenLabel } from './broken-label';
import { LabelBox } from './label-box';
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
  const [first = label] = label.split(SPACE, 1);
  const rest = label.slice(first.length).trim();
  // One word is never broken: a longer one has the control under it.
  const isWord = rest === '';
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
      <LabelBox least={labelLeast} isWhole={isWord}>
        {labelLeast === undefined || isWord ? (
          <UiText weight="semiBold">{label}</UiText>
        ) : (
          <BrokenLabel label={label} first={first} rest={rest} />
        )}
      </LabelBox>
      {children}
    </View>
  );
};
