import type { RowChange } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { z } from 'zod';

import { SERVER_ONLY_TABLES } from './table-schemas';

// The mirrored rows a local apply wrote, stored with its outbox row: pull never overwrites
// them while the command is pending or quarantined, and a discard of the quarantine puts
// exactly these back to the server's copies.

export const touchedRowSchema = z.object({ table: z.enum(TABLE_NAME), id: z.string() });
export type TouchedRow = z.infer<typeof touchedRowSchema>;

const touchedListSchema = z.array(touchedRowSchema);

/** One key per row, for set lookups. */
export const touchedKey = (row: TouchedRow): string => `${row.table}:${row.id}`;

/** The distinct mirrored rows of an apply's changes, in first-touch order. */
export const touchedRowsOf = (changes: readonly RowChange[]): readonly TouchedRow[] => {
  const rows = new Map<string, TouchedRow>();
  for (const { table, id } of changes) {
    if (!SERVER_ONLY_TABLES.has(table)) rows.set(touchedKey({ table, id }), { table, id });
  }
  return [...rows.values()];
};

const jsonOf = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/** The outbox column back as rows; null when it is corrupt (healCorruptTouched reports it). */
export const parseTouched = (json: string): readonly TouchedRow[] | null => {
  const parsed = touchedListSchema.safeParse(jsonOf(json));
  return parsed.success ? parsed.data : null;
};
