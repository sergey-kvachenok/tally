import { fileURLToPath } from 'node:url';

import type { PGlite } from '@electric-sql/pglite';
import { ROW_CHANGE_OP } from '@tally/shared/row-change';
import { camelOf, pascalOf } from '@tally/shared/table-shape';

import { replayedDatabase } from './replayed-database';

// The client's row-change metadata, read from the replayed migrations: the allowlisted tables and
// their operations (cmd_row_change_tables) and each table's primary key (the catalog). Rendered
// into the committed module the phone and the shared appliers import; tests/row-change-tables.
// test.ts compares it with the replay and never writes it.

export const GENERATED_METADATA_FILE = fileURLToPath(
  new URL('../../packages/shared/src/model/row-change-tables.generated.ts', import.meta.url),
);

type AllowlistedTable = {
  readonly table: string;
  readonly ops: readonly string[];
  readonly key: readonly string[];
};

const ALLOWLIST_SQL = `
  select t.table_name as table, t.ops, array(
    select a.attname::text
    from pg_catalog.pg_constraint k
    cross join unnest(k.conkey) with ordinality as c (attnum, position)
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = c.attnum
    where k.conrelid = pg_catalog.to_regclass('public.' || t.table_name) and k.contype = 'p'
    order by c.position
  ) as key
  from public.cmd_row_change_tables() t
  order by t.table_name`;

const KNOWN_OPS: ReadonlySet<string> = new Set(Object.values(ROW_CHANGE_OP));

/** The allowlist of a replayed database; a table without a one-column key is refused. */
export const readAllowlist = async (pg: PGlite): Promise<readonly AllowlistedTable[]> => {
  const { rows } = await pg.query<AllowlistedTable>(ALLOWLIST_SQL);
  for (const { table, ops, key } of rows) {
    if (key.length !== 1) {
      throw new Error(
        `${table} has a key of ${String(key.length)} columns; RowChange.id holds one`,
      );
    }
    const unknown = ops.filter((op) => !KNOWN_OPS.has(op));
    if (unknown.length > 0)
      throw new Error(`${table} allows unknown operations: ${unknown.join()}`);
  }
  return rows;
};

const HEADER = [
  '// Generated from the SQL allowlist (cmd_row_change_tables) and the primary keys of the',
  '// replayed migrations. Never edit by hand.',
];

const constantOf = (name: string, entries: readonly string[]): string[] => [
  `export const ${name} = {`,
  ...entries.map((entry) => `  ${entry},`),
  '} as const;',
];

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
      'TABLE_OPS',
      tables.map(({ table, ops }) => `${table}: [${ops.map((op) => `'${op}'`).join(', ')}]`),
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
