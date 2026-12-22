import { fileURLToPath } from 'node:url';

import type { PGlite } from '@electric-sql/pglite';
import { camelOf, pascalOf } from '@tally/shared/table-shape';

import { CLIENT_ROLE } from './client-roles';
import { replayedDatabase } from './replayed-database';
import { SERVER_SCHEMA } from './server-schema';

// The functions a signed-in client may call over the Data API and their argument names, read from
// the replayed migrations (the grants and pg_proc), rendered into the module the phone's
// transport calls them through. tests/client-rpc.test.ts compares the committed module with the
// replay and never writes it.

export const GENERATED_CLIENT_RPC_FILE = fileURLToPath(
  new URL('../../apps/mobile/src/lib/sync/client-rpc.generated.ts', import.meta.url),
);

type ClientFunction = {
  readonly name: string;
  readonly args: readonly string[];
  readonly modes: readonly string[] | null;
};

/**
 * Every function of the API schema the signed-in role may execute, by name. PostgreSQL keeps no
 * names at all (null) when no argument has one: each is read as an empty name then.
 */
const CLIENT_FUNCTIONS_SQL = `
  select p.proname as name, p.proargmodes as modes,
    coalesce(p.proargnames, pg_catalog.array_fill(''::text, array[p.pronargs::integer])) as args
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = $1 and pg_catalog.has_function_privilege($2, p.oid, 'execute')
  order by p.proname`;

/**
 * The client functions of a replayed database. An overloaded name, or an argument that is not a
 * named input, cannot be called by named arguments alone: it stops the generator.
 */
export const readClientFunctions = async (pg: PGlite): Promise<readonly ClientFunction[]> => {
  const { rows } = await pg.query<ClientFunction>(CLIENT_FUNCTIONS_SQL, [
    SERVER_SCHEMA,
    CLIENT_ROLE.Authenticated,
  ]);
  const names = rows.map((row) => row.name);
  for (const { name, args, modes } of rows) {
    if (names.indexOf(name) !== names.lastIndexOf(name)) {
      throw new Error(`${name} is overloaded; a client calls it by name`);
    }
    if (modes !== null || args.some((arg) => arg === '')) {
      throw new Error(`${name} has an argument that is not a named input`);
    }
  }
  return rows;
};

const HEADER = [
  '// Generated from the functions the signed-in client may execute in the replayed migrations.',
  '// Never edit by hand.',
];

/** The text of the committed module. */
export const clientRpcModuleText = (functions: readonly ClientFunction[]): string =>
  [
    ...HEADER,
    '',
    'export const CLIENT_RPC = {',
    ...functions.map(({ name, args }) => {
      const pairs = args.map((arg) => `${camelOf(arg)}: '${arg}'`).join(', ');
      return [
        `  ${pascalOf(name)}: {`,
        `    name: '${name}',`,
        `    args: { ${pairs} },`,
        '  },',
      ].join('\n');
    }),
    '} as const;',
    '',
  ].join('\n');

/** The module the committed migrations give now: replays them, reads the grants, renders them. */
export const renderedClientRpcModule = async (): Promise<string> => {
  const pg = await replayedDatabase();
  try {
    return clientRpcModuleText(await readClientFunctions(pg));
  } finally {
    await pg.close();
  }
};
