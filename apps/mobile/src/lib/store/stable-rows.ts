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
