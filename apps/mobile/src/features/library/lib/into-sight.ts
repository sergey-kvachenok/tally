/** Where something is in the window. */
export type Span = { readonly y: number; readonly height: number };

type Seen = {
  readonly row: Span;
  readonly list: Span;
  /** How far the list is scrolled. */
  readonly offset: number;
  /** At the end of the list, under the toast and the space over it. */
  readonly covered: number;
};

/**
 * Where to scroll the list so that a row that is not in sight comes to its middle (requirements 4.6),
 * or right above a toast that reaches higher; null when the row is in sight already. A row that does
 * not fit above the toast shows its beginning.
 */
export const offsetIntoSight = ({ row, list, offset, covered }: Seen): number | null => {
  const top = row.y - list.y;
  const lowest = list.height - covered - row.height;
  if (top >= 0 && top <= lowest) return null;
  const wanted = Math.max(0, Math.min((list.height - row.height) / 2, lowest));
  return Math.max(0, offset + top - wanted);
};
