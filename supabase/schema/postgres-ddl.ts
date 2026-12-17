import {
  COLUMN_CHECK,
  type ColumnCheck,
  type ColumnSpec,
  STORAGE_KIND,
  type StorageKind,
} from '@tally/shared/table-shape';

import { storedInstantOf } from './stored-instant';

// Postgres DDL rendered from column specs, never written by hand: the columns of a server table,
// their types, nullability and row-local checks. The key, references, defaults, triggers and
// access are the migration's own SQL (.claude/rules/supabase.md, "Migrations").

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

const literal = (value: string): string => `'${value.replaceAll("'", "''")}'`;

const wholeNumber = (value: number): string => {
  if (!Number.isSafeInteger(value)) throw new TypeError(`Not a whole number: ${String(value)}`);
  return String(value);
};

const predicateOf = (column: string, check: ColumnCheck): string => {
  switch (check.kind) {
    case COLUMN_CHECK.OneOf:
      return `${column} in (${check.values.map(literal).join(', ')})`;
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
  if (column.primaryKey) {
    throw new TypeError(`The key of ${table} is its migration's, never the rendered shape's`);
  }
  const name = identifier(column.name);
  const check =
    column.check === null
      ? ''
      : ` constraint ${checkNameOf(table, name)} check (${predicateOf(name, column.check)})`;
  return `  ${name} ${POSTGRES_TYPE[column.kind]}${column.nullable ? '' : ' not null'}${check}`;
};

/** `create table schema.table (...)` with the columns of the spec, in field order. */
export const createTableSql = (
  schema: string,
  table: string,
  columns: readonly ColumnSpec[],
): string =>
  `create table ${identifier(schema)}.${identifier(table)} (\n${columns
    .map((column) => columnSql(table, column))
    .join(',\n')}\n);`;
