import { TABLE_NAME, type TableName } from '@tally/shared/model';

// The rows a local apply wrote: what a point update of the store reads back.

export type TouchedRow = { readonly table: TableName; readonly id: string };

/** One text per row, for a map of rows of several tables. */
export const rowKeyOf = ({ table, id }: TouchedRow): string => `${table}:${id}`;

/** The distinct rows of an apply's changes, in first-touch order. */
export const touchedRowsOf = (changes: readonly TouchedRow[]): readonly TouchedRow[] => {
  const rows = new Map<string, TouchedRow>();
  for (const change of changes) {
    rows.set(rowKeyOf(change), { table: change.table, id: change.id });
  }
  return [...rows.values()];
};

/** Whether a workout itself was written: one began, ended, came back or went. */
export const touchesWorkout = (rows: readonly TouchedRow[]): boolean =>
  rows.some(({ table }) => table === TABLE_NAME.Workouts);
