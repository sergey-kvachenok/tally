import {
  COLUMN_CHECK,
  type ColumnCheck,
  type ColumnSpec,
  STORAGE_KIND,
  type StorageKind,
} from '@tally/shared/table-shape';

import { sqlLiteral } from './sql-text';
import { storedInstantOf } from './stored-instant';

// Postgres DDL rendered from column specs, never written by hand: the columns of a server table,
// their types, nullability and row-local checks, and the key where the columns mark one (the
// catalog's tables), and the reference to the table its rows belong to. The other keys, references, defaults, triggers and access are the migration's own SQL (.claude/rules/supabase.md, "Migrations").

export const POSTGRES_TYPE: Readonly<Record<StorageKind, string>> = {
  [STORAGE_KIND.Text]: 'text',
  [STORAGE_KIND.Uuid]: 'uuid',
  [STORAGE_KIND.Timestamp]: 'timestamptz',
  [STORAGE_KIND.Integer]: 'integer',
  [STORAGE_KIND.Boolean]: 'boolean',
};

const IDENTIFIER = /^[a-z][a-z0-9_]*$/;
/** Postgres keeps the first 63 bytes of a name (NAMEDATALEN - 1) and drops the rest silently. */
const IDENTIFIER_MAX_LENGTH = 63;

const identifier = (name: string): string => {
  if (!IDENTIFIER.test(name) || name.length > IDENTIFIER_MAX_LENGTH) {
    throw new TypeError(`Not a plain Postgres identifier: ${name}`);
  }
  return name;
};

const wholeNumber = (value: number): string => {
  if (!Number.isSafeInteger(value)) throw new TypeError(`Not a whole number: ${String(value)}`);
  return String(value);
};

const predicateOf = (column: string, check: ColumnCheck): string => {
  switch (check.kind) {
    case COLUMN_CHECK.OneOf:
      return `${column} in (${check.values.map(sqlLiteral).join(', ')})`;
    case COLUMN_CHECK.NoneOrAtLeast:
      return `${column} = ${wholeNumber(check.none)} or ${column} >= ${wholeNumber(check.min)}`;
    case COLUMN_CHECK.StoredInstant:
      // Not "=": the function gives null for infinity, and a check passes on null.
      return `${column} is not distinct from ${storedInstantOf(column)}`;
  }
};

/** The name Postgres gives a column check by itself, written out so every rendering matches. */
const checkNameOf = (table: string, column: string): string =>
  identifier(`${table}_${column}_check`);

const columnSql = (table: string, column: ColumnSpec): string => {
  const name = identifier(column.name);
  const check =
    column.check === null
      ? ''
      : ` constraint ${checkNameOf(table, name)} check (${predicateOf(name, column.check)})`;
  return `  ${name} ${POSTGRES_TYPE[column.kind]}${column.nullable ? '' : ' not null'}${check}`;
};

/** The key the columns mark, if any, under the name Postgres gives it by itself. */
const keySql = (table: string, columns: readonly ColumnSpec[]): string[] => {
  const key = columns.filter((column) => column.primaryKey).map(({ name }) => identifier(name));
  return key.length === 0
    ? []
    : [`  constraint ${identifier(`${table}_pkey`)} primary key (${key.join(', ')})`];
};

/** A reference by one column to the key of another table of the same schema. */
export type TableReference = {
  readonly column: string;
  readonly table: string;
  readonly key: string;
};

/** The reference under the name Postgres gives it by itself. */
const referenceSql = (schema: string, table: string, { column, ...to }: TableReference): string =>
  `  constraint ${identifier(`${table}_${column}_fkey`)} foreign key (${identifier(column)}) references ${identifier(schema)}.${identifier(to.table)} (${identifier(to.key)})`;

/** `create table schema.table (...)` with the columns of the spec, in field order. */
export const createTableSql = (
  schema: string,
  table: string,
  columns: readonly ColumnSpec[],
  parent?: TableReference,
): string =>
  `create table ${identifier(schema)}.${identifier(table)} (\n${[
    ...columns.map((column) => columnSql(table, column)),
    ...keySql(table, columns),
    ...(parent === undefined ? [] : [referenceSql(schema, table, parent)]),
  ].join(',\n')}\n);`;
