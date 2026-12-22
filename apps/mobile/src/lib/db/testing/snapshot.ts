import type { LocalDb, SqlRow } from '../local-db';
import { LOCAL_TABLE_SHAPES } from '../schema/local-tables';

// Tests only: every row of every table the phone keeps (the outbox and sync_meta included), in a
// stable order, so a test can say "nothing on the phone changed" of the whole database.

export type LocalSnapshot = Readonly<Record<string, readonly SqlRow[]>>;

export const snapshotLocalDb = (db: LocalDb): LocalSnapshot =>
  Object.fromEntries(
    LOCAL_TABLE_SHAPES.map((table) => {
      const order = table.columns.map((column) => column.name).join(', ');
      return [table.name, db.all(`SELECT * FROM ${table.name} ORDER BY ${order}`)];
    }),
  );
