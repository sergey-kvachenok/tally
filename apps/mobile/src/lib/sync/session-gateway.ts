import type { SupabaseClient } from '@supabase/supabase-js';

import { sessionTokenOf } from './session';
import { type BearerGateway, createSupabaseGateway, type SyncGateway } from './supabase-gateway';

// Every call that reads or writes as the user goes out only with the access token of the
// STORED user's session (sync_meta.user_id), sent explicitly. Without one, supabase-js would
// send the anon key: RLS would answer "no rows", which a discard or the deferred retry would
// read as "the server has none" and delete local rows, and Realtime could deliver another
// account's commands. So each call first takes that token and, without it, fails like an
// unreachable server (retried later), never an empty success; Realtime is not subscribed.

/** The stored user's current access token, or null (no session, or another user's). */
export type SessionToken = () => Promise<string | null>;

export const NO_SESSION_DETAIL = 'no session of the stored user';

/** A call refused here (not by the server): the session's condition, not a failure of its own. */
export const isNoSession = (detail: string): boolean => detail === NO_SESSION_DETAIL;

/** The function call answered like a failed request (transport: rejected, retried). */
const noSessionError = (): Error =>
  Object.assign(new Error(NO_SESSION_DETAIL), { name: 'NoSessionError' });

const failed = () => ({ ok: false as const, detail: NO_SESSION_DETAIL });

const asUser =
  <A extends readonly unknown[], R>(
    token: SessionToken,
    call: (bearer: string, ...args: A) => Promise<R>,
    refused: () => R,
  ) =>
  async (...args: A): Promise<R> => {
    const bearer = await token();
    return bearer === null ? refused() : call(bearer, ...args);
  };

/** Realtime only with the stored user's session; a failed check subscribes nothing. */
const subscribeAsUser =
  (token: SessionToken, gateway: BearerGateway): SyncGateway['subscribeForeignCommands'] =>
  (deviceId, onRecord) => {
    let unsubscribe: (() => void) | null = null;
    let stopped = false;
    void token()
      .then((bearer) => {
        if (bearer !== null && !stopped) {
          unsubscribe = gateway.subscribeForeignCommands(deviceId, onRecord);
        }
      })
      .catch(() => null);
    return () => {
      stopped = true;
      unsubscribe?.();
    };
  };

export const requireSession = (gateway: BearerGateway, token: SessionToken): SyncGateway => ({
  invoke: asUser(token, gateway.invoke, () => ({ data: null, error: noSessionError() })),
  pullBound: asUser(token, gateway.pullBound, failed),
  selectTablePage: asUser(token, gateway.selectTablePage, failed),
  selectForeignCommands: asUser(token, gateway.selectForeignCommands, failed),
  selectByIds: asUser(token, gateway.selectByIds, failed),
  upsertDevice: asUser(token, gateway.upsertDevice, failed),
  subscribeForeignCommands: subscribeAsUser(token, gateway),
});

/** The app's gateway: supabase-js, every call as the stored user `userId` or not at all. */
export const createSessionGateway = (client: SupabaseClient, userId: string): SyncGateway =>
  requireSession(createSupabaseGateway(client), () => sessionTokenOf(client.auth, userId));
