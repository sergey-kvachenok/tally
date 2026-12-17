import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

// The rows a local apply wrote: what a point update of the store reads back.

export type TouchedRow = { readonly table: TableName; readonly id: string };

/** The distinct rows of an apply's changes, in first-touch order. */
export const touchedRowsOf = (changes: readonly RowChange[]): readonly TouchedRow[] => {
  const rows = new Map<string, TouchedRow>();
  for (const { table, id } of changes) rows.set(`${table}:${id}`, { table, id });
  return [...rows.values()];
};
