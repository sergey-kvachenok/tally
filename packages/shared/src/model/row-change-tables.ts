import { pascalOf } from './table-shape/column-case';
import { ROW_SCHEMAS } from './table-shape/row-schemas';
import {
  OWNER_FIELD,
  TABLE_FACTS,
  type TableName,
  type UniqueWhileNull,
} from './table-shape/table-facts';

// The tables a command's row changes may write and, per table, what is asked about it by its name:
// all of it derived from the row schemas (ROW_SCHEMAS) and what is declared beside them (TABLE_FACTS).

export type { TableName };

/** The tables, in the order of ROW_SCHEMAS. */
export const TABLE_NAMES = Object.keys(ROW_SCHEMAS) as readonly TableName[];

type PascalOf<S extends string> = S extends `${infer Head}_${infer Rest}`
  ? `${Capitalize<Head>}${PascalOf<Rest>}`
  : Capitalize<S>;

/** Each table under the name the code calls it by: user_settings is TABLE_NAME.UserSettings. */
export const TABLE_NAME = Object.fromEntries(
  TABLE_NAMES.map((table) => [pascalOf(table), table]),
) as { readonly [T in TableName as PascalOf<T>]: T };

/** Whether a text read from outside names one of the tables. */
export const isTableName = (text: string): text is TableName =>
  TABLE_NAMES.some((table) => table === text);

type Facts = typeof TABLE_FACTS;
type PerTable<V> = Readonly<Record<TableName, V>>;
const perTable = <V>(valueOf: (table: TableName) => V): PerTable<V> =>
  Object.fromEntries(TABLE_NAMES.map((table) => [table, valueOf(table)])) as PerTable<V>;

/** The field of each table's key. */
export const TABLE_KEY = perTable((table) => TABLE_FACTS[table].key) as {
  readonly [T in TableName]: Facts[T]['key'];
};

/** The field that names the owner of a row. */
export const TABLE_OWNER = perTable((): typeof OWNER_FIELD => OWNER_FIELD);

/** The operations a command may send for a table. */
export const TABLE_OPS = perTable((table) => TABLE_FACTS[table].ops) as {
  readonly [T in TableName]: Facts[T]['ops'];
};
export type TableOp<T extends TableName> = Facts[T]['ops'][number];

/** The lists of fields only one row of the table holds together. */
export const TABLE_UNIQUE = perTable((table): readonly (readonly string[])[] => {
  const facts = TABLE_FACTS[table];
  return 'unique' in facts ? facts.unique : [];
});

/** The same of what only one row holds while a field is empty. */
export const TABLE_UNIQUE_WHILE_NULL = perTable((table): readonly UniqueWhileNull[] => {
  const facts = TABLE_FACTS[table];
  return 'uniqueWhileNull' in facts ? facts.uniqueWhileNull : [];
});

/** Per field that names a row of another table, the table of the row it is deleted with. */
export const TABLE_CASCADE = perTable((table): Readonly<Record<string, TableName>> => {
  const facts = TABLE_FACTS[table];
  return 'cascade' in facts ? facts.cascade : {};
});
