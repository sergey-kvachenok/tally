import type { SyncGateway } from './supabase-gateway';

// Every call that reads or writes as the user goes out only with a session of the STORED
// user (sync_meta.user_id). Without one, supabase-js would send the anon key: RLS would answer
// "no rows", which a discard or the deferred retry would read as "the server has none" and
// delete local rows, and Realtime could deliver another account's commands. So each call
// first checks the session and, without it, fails like an unreachable server (retried later),
// never an empty success; Realtime is not subscribed.

/** Whether the persisted session belongs to the stored user (session.ts). */
export type HasSession = () => Promise<boolean>;

export const NO_SESSION_DETAIL = 'no session of the stored user';

/** The function call answered like a failed request (transport: rejected, retried). */
const noSessionError = (): Error =>
  Object.assign(new Error(NO_SESSION_DETAIL), { name: 'NoSessionError' });

const gated =
  <A extends readonly unknown[], R>(
    hasSession: HasSession,
    call: (...args: A) => Promise<R>,
    refused: () => R,
  ) =>
  async (...args: A): Promise<R> =>
    (await hasSession()) ? call(...args) : refused();

const failed = () => ({ ok: false as const, detail: NO_SESSION_DETAIL });

export const requireSession = (gateway: SyncGateway, hasSession: HasSession): SyncGateway => ({
  invoke: gated(hasSession, gateway.invoke, () => ({ data: null, error: noSessionError() })),
  pullBound: gated(hasSession, gateway.pullBound, failed),
  selectTablePage: gated(hasSession, gateway.selectTablePage, failed),
  selectForeignCommands: gated(hasSession, gateway.selectForeignCommands, failed),
  selectByIds: gated(hasSession, gateway.selectByIds, failed),
  upsertDevice: gated(hasSession, gateway.upsertDevice, failed),
  subscribeForeignCommands: (deviceId, onRecord) => {
    let stop: (() => void) | null = null;
    let stopped = false;
    void hasSession().then((ok) => {
      if (ok && !stopped) stop = gateway.subscribeForeignCommands(deviceId, onRecord);
    });
    return () => {
      stopped = true;
      stop?.();
    };
  },
});
