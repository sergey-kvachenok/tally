import type { SupabaseClient } from '@supabase/supabase-js';
import { TABLE_NAME } from '@tally/shared/model';
import { TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSessionGateway } from './session-gateway';
import type { SyncGateway } from './supabase-gateway';
import { settle } from './testing/fakes';

// The app's gateway as start-runtime builds it, over a fake supabase-js client: without the
// stored user's session nothing reaches PostgREST, the RPC, the Edge Function or Realtime;
// with it, every call carries that session's token in its own Authorization header (the
// fake answers an unauthorized read with [] as RLS does for the anon key).

const TOKEN = 'token-of-the-stored-user';
const AUTHORIZATION = 'Authorization';
const ROW = { id: TEST_ID.Set };

type Session = { user: { id: string }; access_token: string } | null;

/**
 * A thenable query builder: its data only when the explicit header names the user's token;
 * the header it was sent with (or none) is logged per call, as `<call> <Authorization>`.
 */
const builder = (call: string, data: unknown, sentWith: string[]): unknown => {
  const headers = new Map<string, string>();
  const proxy: unknown = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === 'then') {
          const authorization = headers.get(AUTHORIZATION) ?? 'none';
          sentWith.push(`${call} ${authorization}`);
          const authorized = authorization === `Bearer ${TOKEN}`;
          const answer = { data: authorized ? data : [], error: null };
          return (resolve: (v: unknown) => void) => {
            resolve(answer);
          };
        }
        return (...args: unknown[]) => {
          if (prop === 'setHeader') headers.set(String(args[0]), String(args[1]));
          return proxy;
        };
      },
    },
  );
  return proxy;
};

const fakeClient = (session: Session) => {
  const calls: string[] = [];
  const invoked: unknown[] = [];
  const sentWith: string[] = [];
  const channel = { on: () => channel, subscribe: () => channel };
  const client = {
    auth: { getSession: () => Promise.resolve({ data: { session }, error: null }) },
    from: (table: string) => {
      calls.push(`from:${table}`);
      return builder(`from:${table}`, [ROW], sentWith);
    },
    rpc: (name: string) => {
      calls.push(`rpc:${name}`);
      return builder(`rpc:${name}`, TEST_NOW, sentWith);
    },
    functions: {
      invoke: (name: string, options: unknown) => {
        calls.push(`invoke:${name}`);
        invoked.push(options);
        const headers = (options as { headers?: Record<string, string> }).headers ?? {};
        sentWith.push(`invoke:${name} ${headers[AUTHORIZATION] ?? 'none'}`);
        return Promise.resolve({ data: { results: [] }, error: null });
      },
    },
    channel: (name: string) => {
      calls.push(`channel:${name}`);
      return channel;
    },
    removeChannel: () => Promise.resolve('ok'),
  };
  const gateway = createSessionGateway(client as unknown as SupabaseClient, TEST_ID.User);
  return { gateway, calls, invoked, sentWith };
};

const window = { after: null, before: TEST_NOW, limit: 10 };
const device = {
  id: TEST_ID.Device,
  userId: TEST_ID.User,
  platform: 'android' as const,
  appVersion: '1.0.0',
  lastSeenAt: TEST_NOW,
};

/** Every call the engine makes, once. */
const callAll = async (gateway: SyncGateway) => {
  const answers = [
    await gateway.selectByIds(TABLE_NAME.Sets, [TEST_ID.Set]),
    await gateway.selectTablePage(TABLE_NAME.Sets, window),
    await gateway.selectForeignCommands(TEST_ID.Device, window),
    await gateway.pullBound(),
    await gateway.upsertDevice(device),
  ];
  const invoked = await gateway.invoke('apply_commands', { commands: [] });
  const stop = gateway.subscribeForeignCommands(TEST_ID.Device, () => undefined);
  await settle();
  stop();
  return { answers, invoked };
};

describe('the app gateway without the stored user session', () => {
  it.each([
    ['no session', null],
    ["another user's session", { user: { id: TEST_ID.OtherUser }, access_token: 'other' }],
  ])('%s: nothing reaches the server, every call fails', async (_, session) => {
    const { gateway, calls } = fakeClient(session);
    const { answers, invoked } = await callAll(gateway);
    expect(calls).toEqual([]);
    for (const answer of answers) expect(answer.ok).toBe(false);
    expect(invoked.error).toBeInstanceOf(Error);
  });
});

describe('the app gateway with the stored user session', () => {
  it('sends the checked token itself on every call', async () => {
    const { gateway, calls, invoked } = fakeClient({
      user: { id: TEST_ID.User },
      access_token: TOKEN,
    });
    expect(await gateway.selectByIds(TABLE_NAME.Sets, [TEST_ID.Set])).toEqual({
      ok: true,
      rows: [ROW],
    });
    expect(await gateway.pullBound()).toEqual({ ok: true, bound: TEST_NOW });
    await gateway.invoke('apply_commands', { commands: [] });
    expect(invoked).toEqual([
      { body: { commands: [] }, headers: { [AUTHORIZATION]: `Bearer ${TOKEN}` } },
    ]);
    await callAll(gateway);
    expect(calls).toContain(`channel:command_log:${TEST_ID.Device}`);
  });

  it('every call that reads or writes carries `Bearer <token>`', async () => {
    const { gateway, sentWith } = fakeClient({ user: { id: TEST_ID.User }, access_token: TOKEN });
    const { answers } = await callAll(gateway);
    for (const answer of answers) expect(answer.ok).toBe(true);
    const bearer = `Bearer ${TOKEN}`;
    expect(sentWith).toEqual([
      `from:sets ${bearer}`,
      `from:sets ${bearer}`,
      `from:command_log ${bearer}`,
      `rpc:sync_pull_bound ${bearer}`,
      `from:devices ${bearer}`,
      `invoke:apply_commands ${bearer}`,
    ]);
  });
});
