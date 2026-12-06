import type { RowChange } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { z } from 'zod';

import { SERVER_ONLY_TABLES } from './table-schemas';

// The mirrored rows a local apply wrote, stored with its outbox row: a server refusal
// repairs exactly these from the server, and pull never overwrites them while pending.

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

/** The outbox column back as rows; a corrupt column throws (the caller reports it). */
export const parseTouched = (json: string): readonly TouchedRow[] =>
  touchedListSchema.parse(JSON.parse(json));
