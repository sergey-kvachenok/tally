import { fileURLToPath } from 'node:url';

import type { PGlite } from '@electric-sql/pglite';
import { ROW_CHANGE_OP } from '@tally/shared/row-change';
import { camelOf, pascalOf } from '@tally/shared/table-shape';

import { replayedDatabase } from './replayed-database';

// The client's row-change metadata, read from the replayed migrations: the allowlisted tables, their
// operations and each table's primary key, through the migrations' own query of them
// (cmd_row_change_targets), which the write path reads too, each table's owner column, the one
// whose foreign key references auth.users, its unique constraints and the tables whose deleted row
// takes its rows along. Rendered into the committed module the phone and the shared appliers import;
// tests/row-change-tables.test.ts compares it with the replay and never writes it.

export const GENERATED_METADATA_FILE = fileURLToPath(
  new URL('../../packages/shared/src/model/row-change-tables.generated.ts', import.meta.url),
);

type AllowlistedTable = {
  readonly table: string;
  readonly ops: readonly string[];
  readonly key: readonly string[];
  readonly owner: readonly string[];
  readonly unique: readonly (readonly string[])[];
  /** The columns that hold the key of a row of another allowlisted table whose delete deletes this one. */
  readonly cascade: readonly { readonly column: string | null; readonly parent: string }[];
};

/**
 * The allowlist and keys as the migrations' own query gives them (cmd_row_change_targets), the columns
 * of each table with a foreign key to auth.users, and the columns of each of its unique constraints; one
 * that holds the key, there for a composite reference, says nothing more than the key and is left out.
 * Of a foreign key to another allowlisted table ON DELETE CASCADE, the column that references that
 * table's key; null when none does.
 */
const ALLOWLIST_SQL = `
  select t.table_name as table, t.ops, t.key, array(
    select a.attname::text
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
    where k.conrelid = pg_catalog.to_regclass('public.' || t.table_name)
      and k.contype = 'f' and k.confrelid = 'auth.users'::regclass
    order by a.attname
  ) as owner, coalesce((
    select pg_catalog.json_agg(u.columns order by u.columns)
    from (
      select array(
        select a.attname::text
        from unnest(k.conkey) with ordinality as c (attnum, place)
        join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = c.attnum
        order by c.place
      ) as columns
      from pg_catalog.pg_constraint k
      where k.conrelid = pg_catalog.to_regclass('public.' || t.table_name) and k.contype = 'u'
    ) u
    where not u.columns @> t.key
  ), '[]'::json) as unique, coalesce((
    select pg_catalog.json_agg(
      pg_catalog.json_build_object('column', (
        select a.attname::text
        from unnest(k.conkey, k.confkey) as c (attnum, referenced)
        join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = c.attnum
        join pg_catalog.pg_attribute r on r.attrelid = k.confrelid and r.attnum = c.referenced
        where r.attname = p.key[1]
      ), 'parent', p.table_name)
      order by p.table_name, k.conname
    )
    from pg_catalog.pg_constraint k
    join public.cmd_row_change_targets() p
      on k.confrelid = pg_catalog.to_regclass('public.' || p.table_name)
    where k.conrelid = pg_catalog.to_regclass('public.' || t.table_name)
      and k.contype = 'f' and k.confdeltype = 'c'
  ), '[]'::json) as cascade
  from public.cmd_row_change_targets() t
  order by t.table_name`;

const KNOWN_OPS: ReadonlySet<string> = new Set(Object.values(ROW_CHANGE_OP));

/**
 * The allowlist of a replayed database; refused is a table without one key and one owner column, and
 * one deleted with a row it does not name by its key.
 */
export const readAllowlist = async (pg: PGlite): Promise<readonly AllowlistedTable[]> => {
  const { rows } = await pg.query<AllowlistedTable>(ALLOWLIST_SQL);
  for (const { table, ops, key, owner, cascade } of rows) {
    if (key.length !== 1) {
      throw new Error(
        `${table} has a key of ${String(key.length)} columns; RowChange.id holds one`,
      );
    }
    if (owner.length !== 1) {
      throw new Error(
        `${table} has ${String(owner.length)} columns that reference auth.users; its owner is one`,
      );
    }
    for (const { column, parent } of cascade) {
      if (column === null) {
        throw new Error(`${table} is deleted with a row of ${parent} it does not name by its key`);
      }
    }
    const unknown = ops.filter((op) => !KNOWN_OPS.has(op));
    if (unknown.length > 0)
      throw new Error(`${table} allows unknown operations: ${unknown.join()}`);
  }
  return rows;
};

const HEADER = [
  '// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys, the foreign keys to',
  '// auth.users, the unique constraints and the cascades of the replayed migrations. Never edit by hand.',
];

const constantOf = (name: string, entries: readonly string[]): string[] => [
  `export const ${name} = {`,
  ...entries.map((entry) => `  ${entry},`),
  '} as const;',
];

const listOf = (values: readonly string[]): string =>
  `[${values.map((value) => `'${value}'`).join(', ')}]`;

/** Each list of several on a line of its own, as the formatter of the repository writes them. */
const uniqueOf = (unique: AllowlistedTable['unique']): string => {
  const lists = unique.map((columns) => listOf(columns.map(camelOf)));
  return lists.length > 1
    ? `[\n${lists.map((list) => `    ${list},\n`).join('')}  ]`
    : `[${lists.join('')}]`;
};

const parentsOf = (cascade: AllowlistedTable['cascade']): string =>
  cascade.length === 0
    ? '{}'
    : `{ ${cascade.map(({ column, parent }) => `${camelOf(column ?? '')}: '${parent}'`).join(', ')} }`;

/** The text of the committed module. */
export const metadataModuleText = (tables: readonly AllowlistedTable[]): string =>
  [
    ...HEADER,
    '',
    ...constantOf(
      'TABLE_NAME',
      tables.map(({ table }) => `${pascalOf(table)}: '${table}'`),
    ),
    '',
    ...constantOf(
      'TABLE_KEY',
      tables.map(({ table, key }) => `${table}: '${camelOf(key[0] ?? '')}'`),
    ),
    '',
    ...constantOf(
      'TABLE_OWNER',
      tables.map(({ table, owner }) => `${table}: '${camelOf(owner[0] ?? '')}'`),
    ),
    '',
    ...constantOf(
      'TABLE_OPS',
      tables.map(({ table, ops }) => `${table}: ${listOf(ops)}`),
    ),
    '',
    ...constantOf(
      'TABLE_UNIQUE',
      tables.map(({ table, unique }) => `${table}: ${uniqueOf(unique)}`),
    ),
    '',
    ...constantOf(
      'TABLE_CASCADE',
      tables.map(({ table, cascade }) => `${table}: ${parentsOf(cascade)}`),
    ),
    '',
  ].join('\n');

/** The module the committed migrations give now: replays them, reads the allowlist, renders it. */
export const renderedMetadataModule = async (): Promise<string> => {
  const pg = await replayedDatabase();
  try {
    return metadataModuleText(await readAllowlist(pg));
  } finally {
    await pg.close();
  }
};
