// The rows of a list stay at the places 0..n-1 (decisions/commands.md, "Cards stay at positions 0..n-1"):
// the ones after a row that leaves or comes back move by one, so the two are exact inverses.

type Placed = { readonly position: number };

/** The place of one more row, after all of them. */
export const placeAtEnd = (rows: readonly Placed[]): number => rows.length;

/** The rows whose place in the list is not the one they have, at the place of the list. */
export const movedToPlace = <T extends Placed>(rows: readonly T[]): readonly T[] =>
  rows.flatMap((row, position) => (row.position === position ? [] : [{ ...row, position }]));

/** The list with the rows that left it back, each at its place. */
export const withRowsBack = <T extends Placed>(
  rows: readonly T[],
  back: readonly T[],
): readonly T[] => {
  const all = [...rows];
  for (const row of [...back].sort((a, b) => a.position - b.position)) {
    all.splice(row.position, 0, row);
  }
  return all;
};
