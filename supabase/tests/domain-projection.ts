// The Postgres rows a command writes, in the shape of the in-memory model's domainState():
// camelCase keys, then the shared projectDomainState (no clocks, ISO UTC, key order). The
// convergence suite compares the two sides with this projection.
import type { StoredRow } from '@tally/shared/commands';
import { PHONE_ONLY_TABLES, TABLE_NAME, type TableName } from '@tally/shared/model';
import { type DomainState, projectDomainState } from '@tally/shared/testing';

import type { SchemaDb } from './harness';

export const camelKey = (key: string): string =>
  key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export const snakeKey = (key: string): string =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/**
 * Every command-written table of one user, projected like the memory model's domainState().
 * Phone-only tables (the active-row draft) do not exist here and project as empty.
 */
export const serverDomainState = async (db: SchemaDb, userId: string): Promise<DomainState> => {
  const rows: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const table of Object.values(TABLE_NAME).filter((t) => !PHONE_ONLY_TABLES.has(t))) {
    const found = await db.admin<{ row: Record<string, unknown> }>(
      `select to_jsonb(t) as row from public.${table} t where t.user_id = $1`,
      [userId],
    );
    rows[table] = found.map(({ row }) =>
      Object.fromEntries(Object.entries(row).map(([key, value]) => [camelKey(key), value])),
    );
  }
  return projectDomainState(rows);
};

/** Inserts a camelCase row (a shared row factory's output) into its table. */
export const insertCamelRow = async (
  db: SchemaDb,
  table: TableName,
  row: Readonly<Record<string, unknown>>,
): Promise<void> => {
  const entries = Object.entries(row);
  const columns = entries.map(([key]) => snakeKey(key)).join(', ');
  const params = entries.map((_, index) => `$${String(index + 1)}`).join(', ');
  await db.admin(
    `insert into public.${table} (${columns}) values (${params})`,
    entries.map(([, value]) => value),
  );
};
