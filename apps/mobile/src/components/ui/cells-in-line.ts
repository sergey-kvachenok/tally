type Line = {
  /** The width the line has. */
  readonly width: number;
  readonly gap: number;
  /** The least width of a cell that still holds its text. */
  readonly least: number;
  /** As many as there may be, however wide the screen is. */
  readonly most: number;
};

/** How many equal cells stand side by side: `most`, or as many as fit, at least one. */
export const cellsInLine = ({ width, gap, least, most }: Line): number =>
  Math.min(most, Math.max(1, Math.floor((width + gap) / (least + gap))));
