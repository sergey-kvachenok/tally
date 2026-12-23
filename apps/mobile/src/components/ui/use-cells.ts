import { useWindowDimensions, type ViewStyle } from 'react-native';

import { cellsInLine } from './cells-in-line';

type Cells = {
  /** What the screen keeps on both sides of the line together. */
  readonly outside: number;
  readonly gap: number;
  /** The least width of a cell at the normal font size; it grows with the system font. */
  readonly least: number;
  readonly most: number;
  /** Cells of a line that is not full: they take the whole of it, or stay as wide as the others. */
  readonly lastLine: 'fills' | 'keeps';
};

/** So that the shares of one line, rounded by the layout, never add up to more than the line. */
const SHARE_SLACK = 0.01;

/**
 * Equal cells side by side, `gap` apart, on as many lines as they need: with a large system font fewer
 * stand in a line. `line` is the style of their parent, `cell` of the view around each.
 */
export const useCells = ({ outside, gap, least, most, lastLine }: Cells) => {
  const { width, fontScale } = useWindowDimensions();
  const fitting = cellsInLine({
    width: width - outside,
    gap,
    least: least * Math.max(fontScale, 1),
    most,
  });
  // A bar that no longer fits one line is divided evenly: 3 and 2 cells, not 4 and 1.
  const inLine =
    lastLine === 'fills' && fitting < most ? Math.min(fitting, Math.ceil(most / 2)) : fitting;
  const line: ViewStyle = { flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 };
  const cell: ViewStyle = {
    flexBasis: `${100 / inLine - SHARE_SLACK}%`,
    flexGrow: lastLine === 'fills' ? 1 : 0,
    padding: gap / 2,
  };
  return { line, cell };
};
