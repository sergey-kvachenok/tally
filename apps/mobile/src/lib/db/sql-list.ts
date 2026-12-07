// "?, ?, ?" for an IN (…) list: several rows of one table are read or written by one
// statement, never one statement per row (no N+1).

export const sqlList = (values: readonly unknown[]): string => values.map(() => '?').join(', ');

/** "(?, ?), (?, ?)" for a VALUES list of `width`-wide tuples. */
export const sqlTuples = (count: number, width: number): string =>
  Array.from(
    { length: count },
    () => `(${Array.from({ length: width }, () => '?').join(', ')})`,
  ).join(', ');

/** Ids per IN (…) list: SQLite allows 32766 parameters per statement. */
export const SQL_LIST_CHUNK = 500;

/** `list` in pieces of at most `size` (one statement per piece, never per item). */
export const chunked = <T>(list: readonly T[], size: number = SQL_LIST_CHUNK): readonly T[][] => {
  const pieces: T[][] = [];
  for (let i = 0; i < list.length; i += size) pieces.push(list.slice(i, i + size));
  return pieces;
};
