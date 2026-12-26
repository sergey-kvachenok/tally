import { pascalOf } from './table-shape/column-case';
import { ROW_SCHEMAS } from './table-shape/row-schemas';
import {
  type OneWhile,
  type Reference,
  TABLE_FACTS,
  type TableName,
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

type Facts = typeof TABLE_FACTS;
type PerTable<V> = Readonly<Record<TableName, V>>;
const perTable = <V>(valueOf: (table: TableName) => V): PerTable<V> =>
  Object.fromEntries(TABLE_NAMES.map((table) => [table, valueOf(table)])) as PerTable<V>;

/** The field of each table's key. */
export const TABLE_KEY = perTable((table) => TABLE_FACTS[table].key) as {
  readonly [T in TableName]: Facts[T]['key'];
};

/** The operations a command may write a table's rows with. */
export type TableOp<T extends TableName> = Facts[T]['ops'][number];

/** The lists of fields only one row of the table holds together. */
export const TABLE_UNIQUE = perTable((table): readonly (readonly string[])[] => {
  const facts = TABLE_FACTS[table];
  return 'unique' in facts ? facts.unique : [];
});

/** What only one row of the table holds; null: no such rule. */
export const TABLE_ONE_WHILE = perTable((table): OneWhile | null => {
  const facts = TABLE_FACTS[table];
  return 'oneWhile' in facts ? facts.oneWhile : null;
});

/** The rows of other tables that a row of the table names. */
export const TABLE_REFERENCES = perTable((table): readonly Reference[] => {
  const facts = TABLE_FACTS[table];
  return 'references' in facts ? facts.references : [];
});

/** The fields the table has an index of, each its own, for the queries that find its rows by one. */
export const TABLE_FOUND_BY = perTable((table): readonly string[] => {
  const facts = TABLE_FACTS[table];
  return 'foundBy' in facts ? facts.foundBy : [];
});
