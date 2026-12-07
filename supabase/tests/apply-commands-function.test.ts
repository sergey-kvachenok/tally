// The Edge Function's handler with its RPC wired to PGlite: the bearer token stands in for
// the JWT whose sub becomes auth.uid().
import { COMMAND_KIND, MAX_BATCH_BODY_BYTES } from '@tally/shared/commands';
import { TEST_ID, makeCommand } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  BEARER_PREFIX,
  MAX_BODY_BYTES,
  MAX_COMMANDS_PER_BATCH,
  SQLSTATE_INSUFFICIENT_PRIVILEGE,
} from '../functions/apply_commands/constants.ts';
import { type ApplyRpc, handleApplyCommands } from '../functions/apply_commands/handler.ts';
import { at } from './command-pair';
import { insertDevice } from './fixtures';
import { SchemaDb } from './harness';

const URL = 'https://example.test/functions/v1/apply_commands';
const BEARER = `${BEARER_PREFIX}${TEST_ID.User}`;

let db: SchemaDb;
const pgRpc: ApplyRpc = async (authorization, commands) => {
  try {
    const result = await db.applyCommands(authorization.slice(BEARER_PREFIX.length), commands);
    return { data: result, error: null };
  } catch (error) {
    return { data: null, error: { message: String(error), code: SQLSTATE_INSUFFICIENT_PRIVILEGE } };
  }
};

beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(TEST_ID.User);
  await insertDevice(db, TEST_ID.User, TEST_ID.Device);
});
afterAll(() => db.close());

const post = (body: string, headers: Record<string, string> = { Authorization: BEARER }) =>
  new Request(URL, { method: 'POST', body, headers });

const answer = async (response: Response) => ({
  status: response.status,
  body: (await response.json()) as unknown,
});

describe('apply_commands Edge Function', () => {
  it('passes the commands to SQL and returns its results', async () => {
    const command = makeCommand(COMMAND_KIND.UpdateSettings, { soundEnabled: false }, at(100));
    const response = await handleApplyCommands(
      post(JSON.stringify({ commands: [command] })),
      pgRpc,
    );
    expect(await answer(response)).toEqual({
      status: 200,
      body: { results: [{ commandId: command.commandId, result: 'applied' }] },
    });
  });

  it('refuses a request without a bearer token', async () => {
    const response = await handleApplyCommands(post('{"commands": []}', {}), pgRpc);
    expect(await answer(response)).toEqual({
      status: 401,
      body: { error: 'missing_authorization' },
    });
  });

  it('refuses another method than POST', async () => {
    const response = await handleApplyCommands(new Request(URL, { method: 'GET' }), pgRpc);
    expect(response.status).toBe(405);
  });

  it.each([
    ['not JSON', 'nope'],
    ['no commands array', '{"commands": {}}'],
    ['a bare array', '[]'],
  ])('refuses a body that is %s', async (_, body) => {
    expect(await answer(await handleApplyCommands(post(body), pgRpc))).toEqual({
      status: 400,
      body: { error: 'invalid_body' },
    });
  });

  it('refuses more commands than the cap', async () => {
    const body = JSON.stringify({
      commands: Array.from({ length: MAX_COMMANDS_PER_BATCH + 1 }, () => ({})),
    });
    const response = await handleApplyCommands(post(body), pgRpc);
    expect((await answer(response)).body).toEqual({ error: 'too_many_commands' });
  });

  it('refuses a body over the byte cap before parsing it', async () => {
    const response = await handleApplyCommands(post('x'.repeat(MAX_BODY_BYTES + 1)), pgRpc);
    expect((await answer(response)).body).toEqual({ error: 'body_too_large' });
  });

  it('answers 403 when SQL refuses the caller', async () => {
    await db.admin(`update public.profiles set status = 'blocked' where id = $1`, [TEST_ID.User]);
    const response = await handleApplyCommands(post('{"commands": []}'), pgRpc);
    await db.admin(`update public.profiles set status = 'active' where id = $1`, [TEST_ID.User]);
    const { status, body } = await answer(response);
    expect({ status, error: (body as { error: string }).error }).toEqual({
      status: 403,
      error: 'forbidden',
    });
  });

  it('settles with an error answer when the RPC throws', async () => {
    const throwing: ApplyRpc = () => Promise.reject(new Error('network down'));
    const response = await handleApplyCommands(post('{"commands": []}'), throwing);
    expect(await answer(response)).toEqual({
      status: 502,
      body: { error: 'rpc_failed', message: 'network down' },
    });
  });
});

describe('the body cap', () => {
  it('equals the shared MAX_BATCH_BODY_BYTES the phone sizes its batches by', () => {
    expect(MAX_BODY_BYTES).toBe(MAX_BATCH_BODY_BYTES);
  });
});
