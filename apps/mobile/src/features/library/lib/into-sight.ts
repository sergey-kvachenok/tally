type Span = { readonly y: number; readonly height: number };

type Seen = {
  /** Both in the window. */
  readonly row: Span;
  readonly list: Span;
  /** How far the list is scrolled. */
  readonly offset: number;
  /** At the end of the list, under the toast. */
  readonly covered: number;
};

/**
 * Where to scroll the list so that a row that is not in sight comes to its middle (requirements 4.6);
 * null when the row is in sight already.
 */
export const offsetIntoSight = ({ row, list, offset, covered }: Seen): number | null => {
  const top = row.y - list.y;
  if (top >= 0 && top + row.height <= list.height - covered) return null;
  return Math.max(0, offset + top - (list.height - row.height) / 2);
};
