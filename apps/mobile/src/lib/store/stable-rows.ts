// Structural sharing for the projection: an unchanged row keeps its previous object,
// so selectors return the same reference and memoized components skip a render.

const isSameRow = (a: object, b: object): boolean => {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => Object.is(a[key as keyof object], b[key as keyof object]));
};

/** `next`, or `previous` when every field is identical. */
export const reuseRow = <T extends object>(
  previous: T | null | undefined,
  next: T | null,
): T | null => (previous != null && next !== null && isSameRow(previous, next) ? previous : next);

export type RowsById<T> = Readonly<Record<string, T>>;

/**
 * `previous` after the rows `ids` were read again: `rows` are those of them there are, the others are
 * gone. The same object when nothing changed.
 */
export const patchRows = <T extends { readonly id: string }>(
  previous: RowsById<T>,
  ids: readonly string[],
  rows: readonly T[],
): RowsById<T> => {
  const read = new Map(rows.map((row) => [row.id, reuseRow(previous[row.id], row) ?? row]));
  if (ids.every((id) => previous[id] === read.get(id))) return previous;
  const replaced = new Set(ids);
  const kept = Object.entries(previous).filter(([id]) => !replaced.has(id));
  return Object.fromEntries([...kept, ...read]);
};
