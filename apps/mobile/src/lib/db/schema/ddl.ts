import { type ColumnSpec, type RowRule, STORAGE_KIND, type StorageKind } from '@tally/shared/model';

import { sqlText } from '../sql-text';
import { columnCheckSql, rowRuleSql } from './check-sql';

// SQLite DDL rendered from column and index specs, never written by hand. Types follow SQLite
// affinity: text, uuid and timestamp (ISO strings) -> TEXT, integer and boolean (0/1) -> INTEGER,
// decimal -> REAL. The checks: check-sql.ts.

export const SQLITE_TYPE: Readonly<Record<StorageKind, string>> = {
  [STORAGE_KIND.Text]: 'TEXT',
  [STORAGE_KIND.Uuid]: 'TEXT',
  [STORAGE_KIND.Timestamp]: 'TEXT',
  [STORAGE_KIND.Integer]: 'INTEGER',
  [STORAGE_KIND.Decimal]: 'REAL',
  [STORAGE_KIND.Boolean]: 'INTEGER',
};

/** A column whose value, when there is one, is the key of a row of another table. */
export type ReferenceSpec = {
  readonly column: string;
  readonly toTable: string;
  readonly toColumn: string;
  /** Whether the rows that name a row go with it; else it cannot be deleted. */
  readonly cascades: boolean;
};

/** A table the phone keeps. */
export type TableSpec = {
  readonly name: string;
  readonly columns: readonly ColumnSpec[];
  readonly rules: readonly RowRule[];
  readonly references: readonly ReferenceSpec[];
};

const columnSql = (column: ColumnSpec, isWholeKey: boolean): string =>
  [
    `  ${column.name} ${SQLITE_TYPE[column.kind]}`,
    column.nullable ? '' : ' NOT NULL',
    isWholeKey ? ' PRIMARY KEY' : '',
    ` CHECK (${columnCheckSql(column)})`,
  ].join('');

/** Checked when the transaction ends, so the order of its writes does not matter. */
const referenceSql = ({ column, toTable, toColumn, cascades }: ReferenceSpec): string =>
  `  FOREIGN KEY (${column}) REFERENCES ${toTable} (${toColumn})${cascades ? ' ON DELETE CASCADE' : ''} DEFERRABLE INITIALLY DEFERRED`;

/** A key of one column is declared on it, a key of several after the columns, in their order. */
export const createTableSql = ({ name, columns, rules, references }: TableSpec): string => {
  const key = columns.filter((column) => column.primaryKey);
  const isOneColumn = key.length === 1;
  const lines = [
    ...columns.map((column) => columnSql(column, isOneColumn && column.primaryKey)),
    ...(isOneColumn ? [] : [`  PRIMARY KEY (${key.map((column) => column.name).join(', ')})`]),
    ...rules.map((rule) => `  CHECK (${rowRuleSql(rule, columns)})`),
    ...references.map(referenceSql),
  ];
  return `CREATE TABLE IF NOT EXISTS ${name} (\n${lines.join(',\n')}\n);`;
};

/**
 * An index the phone declares: its name, its table, its columns in order, whether unique, and what
 * a column holds in the only rows it has. One without columns holds a constant, so a unique one takes one
 * such row.
 */
export type IndexSpec = {
  readonly name: string;
  readonly table: string;
  readonly columns: readonly string[];
  readonly unique: boolean;
  readonly where?: { readonly column: string; readonly is: string };
};

/** What an index without columns holds in every row. */
const CONSTANT = '(1)';

/** The rows a partial index has. A query finds them through it only when it says the same words. */
export const whereSql = ({ column, is }: NonNullable<IndexSpec['where']>): string =>
  `WHERE ${column} = ${sqlText(is)}`;

export const createIndexSql = (index: IndexSpec): string =>
  `CREATE ${index.unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS ${index.name} ON ${index.table} (${index.columns.length === 0 ? CONSTANT : index.columns.join(', ')})${index.where === undefined ? '' : ` ${whereSql(index.where)}`};`;
