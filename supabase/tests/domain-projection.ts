// The Postgres rows a command writes, in the shape of the in-memory model's domainState():
// camelCase keys, clocks dropped, timestamps as ISO strings in UTC, rows in key order. The
// convergence suite compares the two sides with this projection.
import type { StoredRow } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';
import type { DomainState } from '@tally/shared/testing';

import type { SchemaDb } from './harness';

/** Server and LWW clocks: never equal between a replay on the phone and the server. */
const CLOCK_COLUMNS = ['created_at', 'updated_at', 'client_ts'] as const;
const TIMESTAMP_SUFFIX = 'At';

export const camelKey = (key: string): string =>
  key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export const snakeKey = (key: string): string =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const normalizeValue = (key: string, value: unknown): unknown =>
  key.endsWith(TIMESTAMP_SUFFIX) && typeof value === 'string'
    ? new Date(value).toISOString()
    : value;

const normalizeRow = (row: StoredRow): StoredRow =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, normalizeValue(key, value)]));

const keyOf = (table: TableName, row: StoredRow): string =>
  String(table === TABLE_NAME.UserSettings ? row.userId : row.id);

const sortRows = (table: TableName, rows: readonly StoredRow[]): StoredRow[] =>
  [...rows].sort((a, b) => keyOf(table, a).localeCompare(keyOf(table, b)));

/** The memory side with the same timestamp spelling as the server side. */
export const normalizeDomainState = (state: DomainState): DomainState => {
  const result: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const table of Object.values(TABLE_NAME)) {
    result[table] = sortRows(table, state[table].map(normalizeRow));
  }
  return result as DomainState;
};

/** Every command-written table of one user, projected like domainState(). */
export const serverDomainState = async (db: SchemaDb, userId: string): Promise<DomainState> => {
  const result: Partial<Record<TableName, readonly StoredRow[]>> = {};
  const dropClocks = CLOCK_COLUMNS.map((column) => ` - '${column}'`).join('');
  for (const table of Object.values(TABLE_NAME)) {
    const rows = await db.admin<{ row: Record<string, unknown> }>(
      `select to_jsonb(t)${dropClocks} as row from public.${table} t where t.user_id = $1`,
      [userId],
    );
    const camel = rows.map(({ row }) =>
      Object.fromEntries(Object.entries(row).map(([key, value]) => [camelKey(key), value])),
    );
    result[table] = sortRows(table, camel.map(normalizeRow));
  }
  return result as DomainState;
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
