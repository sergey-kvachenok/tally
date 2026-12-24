import {
  BLANK_CHARACTERS,
  COLUMN_CHECK,
  type ColumnCheck,
  type ColumnSpec,
  FIELD_STATE,
  type RowRule,
  snakeOf,
  STORAGE_KIND,
  type StorageKind,
} from '@tally/shared/table-shape';

import { sqlEscapedLiteral, sqlLiteral } from './sql-text';
import { storedInstantOf } from './stored-instant';

// Postgres DDL rendered from column specs, never written by hand: the columns of a server table,
// their types, nullability and row-local checks, the rules between the columns of a row, and for
// the catalog's tables the key the columns mark and the reference to the table the rows belong to.
// The other keys, references, defaults, triggers and access are the migration's own SQL (.claude/rules/supabase.md, "Migrations").

export const POSTGRES_TYPE: Readonly<Record<StorageKind, string>> = {
  [STORAGE_KIND.Text]: 'text',
  [STORAGE_KIND.Uuid]: 'uuid',
  [STORAGE_KIND.Timestamp]: 'timestamptz',
  [STORAGE_KIND.Integer]: 'integer',
  // Without a precision: numeric(p, s) would round a value of more decimals before any check sees
  // it, and such a value is refused, never rounded.
  [STORAGE_KIND.Decimal]: 'numeric',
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

const decimalNumber = (value: number): string => {
  const text = String(value);
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new TypeError(`Not a plain decimal number: ${text}`);
  return text;
};

const predicateOf = (column: string, check: ColumnCheck): string => {
  switch (check.kind) {
    case COLUMN_CHECK.OneOf:
      return `${column} in (${check.values.map(sqlLiteral).join(', ')})`;
    case COLUMN_CHECK.NoneOrAtLeast:
      return `${column} = ${wholeNumber(check.none)} or ${column} >= ${wholeNumber(check.min)}`;
    case COLUMN_CHECK.WholeBetween:
      return `${column} between ${wholeNumber(check.min)} and ${wholeNumber(check.max)}`;
    case COLUMN_CHECK.DecimalBetween:
      return `${column} between ${decimalNumber(check.min)} and ${decimalNumber(check.max)} and ${column} = pg_catalog.round(${column}, ${wholeNumber(check.scale)})`;
    case COLUMN_CHECK.FilledText:
      return `pg_catalog.char_length(${column}) <= ${wholeNumber(check.maxLength)} and pg_catalog.btrim(${column}, ${sqlEscapedLiteral(BLANK_CHARACTERS)}) <> ''`;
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

/** Whether a column holds something, or nothing, as row-rules.ts means it. */
const isSetSql = (column: ColumnSpec, isSet: boolean): string => {
  if (column.kind !== STORAGE_KIND.Boolean) return `${column.name} is ${isSet ? 'not ' : ''}null`;
  if (column.nullable) throw new TypeError(`${column.name} is a flag that may be null`);
  return isSet ? column.name : `not ${column.name}`;
};

/** A rule between columns, named by all of them. */
const rowRuleSql = (table: string, columns: readonly ColumnSpec[], rule: RowRule): string => {
  const columnOf = (field: string): ColumnSpec => {
    const column = columns.find(({ name }) => name === snakeOf(field));
    if (column === undefined) throw new TypeError(`${table} has no column of ${field}`);
    return column;
  };
  const checkSql = (about: readonly ColumnSpec[], predicate: string): string =>
    `  constraint ${checkNameOf(table, about.map(({ name }) => name).join('_'))} check (${predicate})`;
  if ('exactlyOne' in rule) {
    const about = rule.exactlyOne.map(columnOf);
    const flag = about.find(({ kind }) => kind === STORAGE_KIND.Boolean);
    if (flag !== undefined) throw new TypeError(`${flag.name} is a flag: it is never null`);
    return checkSql(
      about,
      `pg_catalog.num_nonnulls(${about.map(({ name }) => name).join(', ')}) = 1`,
    );
  }
  const [when, about] = [columnOf(rule.when), columnOf(rule.field)];
  return checkSql(
    [when, about],
    `${isSetSql(when, false)} or ${isSetSql(about, rule.must === FIELD_STATE.Set)}`,
  );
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

/** What a table has besides its columns: the table it belongs to, the rules between its columns. */
export type TableExtras = {
  readonly parent?: TableReference;
  readonly rules?: readonly RowRule[];
};

/** `create table schema.table (...)` with the columns of the spec, in field order. */
export const createTableSql = (
  schema: string,
  table: string,
  columns: readonly ColumnSpec[],
  { parent, rules = [] }: TableExtras = {},
): string =>
  `create table ${identifier(schema)}.${identifier(table)} (\n${[
    ...columns.map((column) => columnSql(table, column)),
    ...rules.map((rule) => rowRuleSql(table, columns, rule)),
    ...keySql(table, columns),
    ...(parent === undefined ? [] : [referenceSql(schema, table, parent)]),
  ].join(',\n')}\n);`;
