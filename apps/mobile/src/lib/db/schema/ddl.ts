import { type ColumnSpec, STORAGE_KIND, type StorageKind } from './column-spec';

// SQLite DDL rendered from column specs (column-spec.ts), never written by hand. Types follow
// SQLite affinity: text -> TEXT, integer and boolean (0/1) -> INTEGER, real -> REAL.

export const SQLITE_TYPE: Readonly<Record<StorageKind, string>> = {
  [STORAGE_KIND.Text]: 'TEXT',
  [STORAGE_KIND.Integer]: 'INTEGER',
  [STORAGE_KIND.Boolean]: 'INTEGER',
  [STORAGE_KIND.Real]: 'REAL',
};

const columnSql = (column: ColumnSpec): string =>
  [
    `  ${column.name} ${SQLITE_TYPE[column.kind]}`,
    column.nullable ? '' : ' NOT NULL',
    column.primaryKey ? ' PRIMARY KEY' : '',
  ].join('');

export const createTableSql = (name: string, columns: readonly ColumnSpec[]): string =>
  `CREATE TABLE IF NOT EXISTS ${name} (\n${columns.map(columnSql).join(',\n')}\n);`;

export const index = (name: string, tableName: string, columns: string): string =>
  `CREATE INDEX IF NOT EXISTS ${name} ON ${tableName} (${columns});`;
