import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

type Props = {
  /**
   * The least width of it beside the control at the usual system font; without it the control goes under
   * any label it has no room beside.
   */
  readonly least?: number | undefined;
  /** It is never narrower than its text: one word is not broken. */
  readonly isWhole?: boolean;
  readonly children: ReactNode;
};

/**
 * What a control stands beside in a row that wraps. A large system font leaves too little room there for
 * a label in lines, so with it the control goes under the whole label.
 */
export const LabelBox = ({ least, isWhole = false, children }: Props) => {
  const { fontScale } = useWindowDimensions();
  const beside =
    least === undefined || fontScale > 1
      ? {}
      : isWhole
        ? { minWidth: least }
        : { flexBasis: least, minWidth: 0 };
  return (
    // No flexShrink: Yoga takes the only child that both grows and shrinks for 0 wide, so the control
    // would never wrap and would crush the label instead.
    <View style={{ flexGrow: 1, maxWidth: '100%', ...beside }}>{children}</View>
  );
};
