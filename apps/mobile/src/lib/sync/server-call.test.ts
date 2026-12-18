import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CALL_FAILURE, callServer } from './server-call';
import {
  controlledFetch,
  errorResponse,
  jsonResponse,
  memoryStorage,
  persistedSession,
  testServerClient,
} from './testing/controlled-server';
import { manualTimers, settle } from './testing/manual-timers';

// The one way to the server (server-call.ts), driven through the real supabase-js client with a
// fetch and a session storage the test controls. The answer forms are the ones the installed SDK
// gives (status 0 for a failed or aborted fetch, 200 with an error for an unreadable body).

const RPC = 'register_device';
const ARGS = { device_id: TEST_ID.Device, settings: null };

/** The client after its start-up read of the session, so the test can count the reads after it. */
const setup = async (answer: () => Response | Promise<Response>, session: object | null) => {
  const storage = memoryStorage();
  storage.setSession(session);
  const server = controlledFetch(answer);
  const timers = manualTimers();
  const client = testServerClient(storage, server.fetch, timers);
  await client.auth.getSession();
  const deps = { client, userId: TEST_ID.User, timers };
  return { storage, server, timers, call: () => callServer(deps, RPC, ARGS) };
};

describe('callServer', () => {
  it('calls the RPC with its named arguments and the stored user’s own token', async () => {
    const { server, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    expect(await call()).toEqual({ ok: true, data: { open: true } });
    expect(server.rpcRequests()).toEqual([
      { rpc: RPC, authorization: `Bearer ${TEST_ID.User}`, body: ARGS },
    ]);
  });

  it.each([
    ['no persisted session', null],
    ['another user’s session', persistedSession(TEST_ID.OtherUser)],
    ['a session without a token', persistedSession(TEST_ID.User, '')],
  ])('sends nothing with %s, never the anon key', async (_, session) => {
    const { server, call } = await setup(() => jsonResponse(200, { open: true }), session);
    expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.NoSession });
    expect(server.rpcRequests()).toEqual([]);
  });

  it('sends nothing when the session cannot be read before the deadline', async () => {
    const { storage, server, timers, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    storage.holdRead(1);
    const pending = call();
    await settle();
    timers.runNext();
    expect(await pending).toMatchObject({ ok: false, failure: CALL_FAILURE.SessionUnreadable });
    expect(server.rpcRequests()).toEqual([]);
  });

  it('never starts the RPC once its deadline ended inside the SDK’s own session read', async () => {
    const { storage, server, timers, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    // Read 1 is the call's own; read 2 is the one supabase-js makes before it builds the request.
    const release = storage.holdRead(2);
    const pending = call();
    await settle();
    expect(storage.heldReads()).toBe(1);
    timers.runNext();
    expect(await pending).toMatchObject({ ok: false, failure: CALL_FAILURE.Network });
    release();
    await settle();
    expect(server.rpcRequests()).toEqual([]);
  });

  it.each([
    ['a failed fetch', () => Promise.reject(new TypeError('fetch failed')), CALL_FAILURE.Network],
    ['an unreadable success body', () => jsonResponse(200, '{not json'), CALL_FAILURE.Malformed],
  ])('answers %s as %s', async (_, answer, failure) => {
    const { call } = await setup(answer, persistedSession(TEST_ID.User));
    expect(await call()).toMatchObject({ ok: false, failure });
  });

  it('answers a request that never answers as a network failure at the deadline', async () => {
    const { timers, call } = await setup(
      () => new Promise<Response>(() => undefined),
      persistedSession(TEST_ID.User),
    );
    const pending = call();
    await settle();
    timers.runNext();
    expect(await pending).toMatchObject({ ok: false, failure: CALL_FAILURE.Network });
  });

  it('answers a body that never ends as a network failure at the deadline', async () => {
    const stalled = () =>
      new Response(new ReadableStream({ start: () => undefined }), { status: 200 });
    const { timers, call } = await setup(stalled, persistedSession(TEST_ID.User));
    const pending = call();
    await settle();
    timers.runNext();
    expect(await pending).toMatchObject({ ok: false, failure: CALL_FAILURE.Network });
  });

  it.each([
    [500, '40001'],
    [413, ''],
    [400, '22023'],
  ])('answers status %s with its code', async (status, code) => {
    const answer = () =>
      code === ''
        ? new Response('<html>too large</html>', { status })
        : errorResponse(status, code);
    const { call } = await setup(answer, persistedSession(TEST_ID.User));
    expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.Http, status, code });
  });

  describe('a refused credential, reconciled once', () => {
    const refused = () => errorResponse(401, 'PGRST303');

    it('the same token in the session: rejected, sent once', async () => {
      const { server, call } = await setup(refused, persistedSession(TEST_ID.User));
      expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.CredentialRejected });
      expect(server.rpcRequests()).toHaveLength(1);
    });

    it('the session gone meanwhile: no session', async () => {
      const { storage, call } = await setup(() => {
        storage.setSession(null);
        return refused();
      }, persistedSession(TEST_ID.User));
      expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.NoSession });
    });

    it('a new token meanwhile: the refusal stands, for the next call to retry', async () => {
      const { storage, call } = await setup(() => {
        storage.setSession(persistedSession(TEST_ID.User, 'a-refreshed-token'));
        return refused();
      }, persistedSession(TEST_ID.User));
      expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.Http, status: 401 });
    });

    it('a missing caller (42501) is a credential refusal too', async () => {
      const { call } = await setup(
        () => errorResponse(403, '42501'),
        persistedSession(TEST_ID.User),
      );
      expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.CredentialRejected });
    });
  });
});
