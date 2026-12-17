import { ROW_CHANGE_OP, type RowChange, type StoredRow } from '@tally/shared/commands';
import { type MemorySeed, TEST_NOW } from '@tally/shared/testing';
import { TABLE_KEY, type TableName } from '@tally/shared/model';

/** Seed rows as upserts at each row's own clientTs, for writeRowChanges in tests. */
export const seedChanges = (seed: MemorySeed): readonly RowChange[] =>
  (Object.entries(seed) as [TableName, readonly StoredRow[]][]).flatMap(([table, rows]) =>
    rows.map(
      (row) =>
        ({
          table,
          op: ROW_CHANGE_OP.Upsert,
          id: String(row[TABLE_KEY[table]]),
          row,
          clientTs: typeof row.clientTs === 'string' ? row.clientTs : TEST_NOW,
        }) as RowChange,
    ),
  );
