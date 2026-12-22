import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { REQUEST_TIMEOUT_MS } from './constants';
import { CALL_FAILURE, type CallResult, callServer } from './server-call';
import {
  type Answer,
  controlledFetch,
  errorResponse,
  expiredSession,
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
/** The access token of a session the auth server refreshed. */
const REFRESHED_TOKEN = 'a-refreshed-token';
const ARGS = { device_id: TEST_ID.Device, settings: null };

/** The client after its start-up read of the session, so the test can count the reads after it. */
const setup = async (answer: Answer, session: object | null) => {
  const storage = memoryStorage();
  storage.setSession(session);
  const server = controlledFetch(answer);
  const timers = manualTimers();
  const client = testServerClient(storage, server.fetch, timers);
  await client.auth.getSession();
  const app = { active: true };
  const deps = { client, userId: TEST_ID.User, timers, isActive: () => app.active };
  return { storage, server, timers, app, call: () => callServer(deps, RPC, ARGS) };
};

describe('callServer', () => {
  it('calls the RPC with its named arguments and the stored user’s own token', async () => {
    const { server, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    expect(await call()).toEqual({ ok: true, data: { open: true } });
    expect(server.rpcRequests()).toEqual([
      { rpc: RPC, isSignUp: false, authorization: `Bearer ${TEST_ID.User}`, args: ARGS },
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

  it('sends nothing when the app left the foreground while the session was read', async () => {
    const { storage, server, app, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    const release = storage.holdRead(1);
    const calling = call();
    await settle();
    app.active = false;
    release();
    expect(await calling).toMatchObject({ ok: false, failure: CALL_FAILURE.Inactive });
    expect(server.requests).toEqual([]);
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
    ['is gone', null],
    ['holds another token', persistedSession(TEST_ID.User, REFRESHED_TOKEN)],
    ['is another user’s', persistedSession(TEST_ID.OtherUser)],
  ])('sends the token it checked when the session the SDK reads %s', async (_, meanwhile) => {
    const { storage, server, call } = await setup(
      () => jsonResponse(200, { open: true }),
      persistedSession(TEST_ID.User),
    );
    // Read 2 is the SDK's own: left to itself, it would send what it finds, or the anon key.
    const release = storage.holdRead(2);
    const pending = call();
    await settle();
    storage.setSession(meanwhile);
    release();
    expect(await pending).toMatchObject({ ok: true });
    expect(server.rpcRequests().map((r) => r.authorization)).toEqual([`Bearer ${TEST_ID.User}`]);
  });

  it('refreshes an expired session first and carries the new token; no interval is left', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const { storage, server, call } = await setup(
        ({ rpc }) =>
          jsonResponse(
            200,
            rpc === null ? persistedSession(TEST_ID.User, REFRESHED_TOKEN) : { open: true },
          ),
        persistedSession(TEST_ID.User),
      );
      storage.setSession(expiredSession(TEST_ID.User));
      expect(await call()).toEqual({ ok: true, data: { open: true } });
      expect(server.requests.map(({ rpc }) => rpc)).toEqual([null, RPC]);
      expect(server.requests[1]?.authorization).toBe(`Bearer ${REFRESHED_TOKEN}`);
      expect(storage.session()).toMatchObject({ access_token: REFRESHED_TOKEN });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends nothing with an expired session the auth server no longer refreshes', async () => {
    const { storage, server, call } = await setup(
      () => errorResponse(400, 'refresh_token_not_found'),
      persistedSession(TEST_ID.User),
    );
    storage.setSession(expiredSession(TEST_ID.User));
    expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.NoSession });
    expect(server.rpcRequests()).toEqual([]);
  });

  it('sends nothing and keeps an expired session that cannot be refreshed for lack of network', async () => {
    vi.useFakeTimers();
    try {
      const { storage, server, call } = await setup(
        () => Promise.reject(new TypeError('fetch failed')),
        persistedSession(TEST_ID.User),
      );
      storage.setSession(expiredSession(TEST_ID.User));
      let result: CallResult | null = null;
      void call().then((answer) => {
        result = answer;
      });
      // supabase-js tries the refresh again for a while of its own, on the system's timers.
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
      expect(result).toMatchObject({ ok: false, failure: CALL_FAILURE.SessionUnreadable });
      expect(server.rpcRequests()).toEqual([]);
      expect(storage.session()).toEqual(expiredSession(TEST_ID.User));
    } finally {
      vi.useRealTimers();
    }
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

  it.each([
    ['a numeric code', 413, { code: 413, message: 'too large' }],
    ['a null code', 413, { code: null, message: 'too large' }],
    ['no code', 503, { message: 'unavailable' }],
    ['a null body', 503, 'null'],
    ['a text body', 502, '"bad gateway"'],
  ])('keeps the status of an error with %s', async (_, status, body) => {
    const { call } = await setup(() => jsonResponse(status, body), persistedSession(TEST_ID.User));
    expect(await call()).toMatchObject({ failure: CALL_FAILURE.Http, status, code: '' });
  });

  describe('a refused credential, reconciled once', () => {
    const refused = () => errorResponse(401, 'PGRST303');
    /** Reads after a refused refresh: three are the SDK's own, the next is our second read. */
    const CONFIRMING_READ = 4;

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
        storage.setSession(persistedSession(TEST_ID.User, REFRESHED_TOKEN));
        return refused();
      }, persistedSession(TEST_ID.User));
      expect(await call()).toMatchObject({ ok: false, failure: CALL_FAILURE.Http, status: 401 });
    });

    it('settles within one deadline, its second read of the session included', async () => {
      let refuseRefresh: () => void = () => undefined;
      const { storage, timers, call } = await setup((request) => {
        if (request.rpc === null) {
          return new Promise<Response>((resolve) => {
            refuseRefresh = () => {
              resolve(errorResponse(400, 'refresh_token_not_found'));
            };
          });
        }
        storage.setSession(expiredSession(TEST_ID.User));
        return refused();
      }, persistedSession(TEST_ID.User));
      let result: CallResult | null = null;
      void call().then((answer) => {
        result = answer;
      });
      await settle();
      // The refresh is refused at the last moment; then the read that confirms it stalls.
      timers.advance(REQUEST_TIMEOUT_MS - 1);
      storage.holdRead(CONFIRMING_READ);
      refuseRefresh();
      await settle();
      expect([storage.heldReads(), result]).toEqual([1, null]);
      timers.advance(1);
      await settle();
      expect(result).toMatchObject({ ok: false, failure: CALL_FAILURE.SessionUnreadable });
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
