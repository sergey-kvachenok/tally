import { readFileSync } from 'node:fs';

import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  GENERATED_CLIENT_RPC_FILE,
  readClientFunctions,
  renderedClientRpcModule,
} from '../schema/client-rpc';
import { replayedDatabase } from '../schema/replayed-database';

// The names and argument names the phone calls the server's client functions by have one owner,
// the migrations: the committed module must be what the replay gives, and a function a client
// could not call by named arguments stops the generator.

describe('the generated client RPC module', () => {
  it('is the module the replayed grants and signatures give', async () => {
    const committed = readFileSync(GENERATED_CLIENT_RPC_FILE, 'utf8');
    expect(committed, `${GENERATED_CLIENT_RPC_FILE} is stale: regenerate it`).toBe(
      await renderedClientRpcModule(),
    );
  });
});

describe('reading the client functions', () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = await replayedDatabase();
  });
  afterAll(async () => pg.close());

  it('gives at this head the two entry points with their argument names', async () => {
    expect(await readClientFunctions(pg)).toEqual([
      { name: 'apply_commands', args: ['commands'], modes: null },
      { name: 'register_device', args: ['device_id', 'settings'], modes: null },
    ]);
  });

  it('refuses an overloaded client function', async () => {
    await pg.exec(`create function public.apply_commands(commands jsonb, extra integer)
      returns jsonb language sql as $$ select null::jsonb $$;
      grant execute on function public.apply_commands(jsonb, integer) to authenticated`);
    await expect(readClientFunctions(pg)).rejects.toThrow(/apply_commands is overloaded/);
  });
});
