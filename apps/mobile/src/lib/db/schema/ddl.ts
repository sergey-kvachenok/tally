// DDL builders for the local SQLite mirror. Table and column names equal the Postgres schema
// (supabase/migrations) so sync maps rows one to one; types follow SQLite affinity: uuid /
// timestamptz / text -> TEXT, integer / boolean -> INTEGER (0/1), numeric -> REAL.

/** Columns every user-owned state table carries (mirror of ownedRowSchema). */
const OWNED_COLUMNS = `  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  client_ts TEXT NOT NULL`;

/** Immutable owned rows (versions, rounds): no updated_at. */
const OWNED_IMMUTABLE_COLUMNS = `  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  client_ts TEXT NOT NULL`;

const table = (name: string, head: string, body: string): string =>
  `CREATE TABLE IF NOT EXISTS ${name} (\n${head},\n${body}\n);`;

export const ownedTable = (name: string, body: string): string => table(name, OWNED_COLUMNS, body);

export const ownedImmutableTable = (name: string, body: string): string =>
  table(name, OWNED_IMMUTABLE_COLUMNS, body);

export const plainTable = (name: string, body: string): string =>
  `CREATE TABLE IF NOT EXISTS ${name} (\n${body}\n);`;

export const index = (name: string, tableName: string, columns: string): string =>
  `CREATE INDEX IF NOT EXISTS ${name} ON ${tableName} (${columns});`;
