import { registerDeviceAnswerSchema } from '@tally/shared/commands';
import { uuidSchema } from '@tally/shared/model';

import { SYSTEM_TIMERS } from '../../apps/mobile/src/lib/runtime/system-timers';
import { CLIENT_RPC } from '../../apps/mobile/src/lib/sync/client-rpc.generated';
import {
  createServerClient,
  type ServerClient,
} from '../../apps/mobile/src/lib/sync/create-supabase-client';
import { utf8Length } from '../../apps/mobile/src/lib/sync/outbox-batch';
import { type CallResult, callServer } from '../../apps/mobile/src/lib/sync/server-call';
import { memoryStorage } from '../../apps/mobile/src/lib/sync/testing/controlled-server';
import type { LiveTarget } from './live-target';

// A test account of the live check and its phone's way to the server: the app's own client
// (createServerClient) and its one way to call it (callServer), over the real network. Only the
// session storage is in memory. Every account carries a mark in its user metadata, set by the
// sign-up itself, so one whose answer was lost is found and removed too (removeEverything,
// write-path-check.ts).

export const ACCOUNT_MARK = 'tally_live_check';

/** What the network last carried for an account: the sizes and the raw answer. */
export type Exchange = {
  readonly bytes: number;
  readonly status: number;
  readonly body: string;
  readonly ms: number;
};

export type LiveAccount = {
  readonly userId: string;
  readonly deviceId: string;
  readonly client: ServerClient;
  readonly register: (row: Readonly<Record<string, unknown>>) => Promise<boolean>;
  readonly send: (commands: readonly unknown[]) => Promise<CallResult>;
  /** The last request; null before the first one or when it got no answer. */
  readonly lastExchange: () => Exchange | null;
};

/** A client of the project, its last exchange recorded; it sends nothing once `stopIfAsked` throws. */
const recordedClient = (target: LiveTarget, stopIfAsked: () => void) => {
  let last: Exchange | null = null;
  const recordingFetch: typeof fetch = async (input, init) => {
    stopIfAsked();
    last = null;
    const bytes = typeof init?.body === 'string' ? utf8Length(init.body) : 0;
    const start = performance.now();
    const response = await fetch(input, init);
    const body = await response.clone().text();
    last = { bytes, status: response.status, body, ms: Math.round(performance.now() - start) };
    return response;
  };
  const client = createServerClient({
    url: target.url,
    anonKey: target.anonKey,
    storage: memoryStorage(),
    fetch: recordingFetch,
    timers: SYSTEM_TIMERS,
  });
  return { client, lastExchange: () => last };
};

/** A client without a session: it calls as the signed-out role. */
export const signedOutClient = (target: LiveTarget, stopIfAsked: () => void): ServerClient =>
  recordedClient(target, stopIfAsked).client;

/** Signs up a fresh anonymous account; its phone is not registered yet. */
export const createLiveAccount = async (
  target: LiveTarget,
  deviceId: string,
  stopIfAsked: () => void,
): Promise<LiveAccount> => {
  const { client, lastExchange } = recordedClient(target, stopIfAsked);
  const { data, error } = await client.auth.signInAnonymously({
    options: { data: { [ACCOUNT_MARK]: true } },
  });
  if (error !== null) {
    throw new Error(`the sign-up failed (status ${String(error.status)}, ${error.code ?? '-'})`);
  }
  const userId = uuidSchema.parse(data.user?.id);
  const deps = { client, userId, timers: SYSTEM_TIMERS, isActive: () => true };
  const { ApplyCommands, RegisterDevice } = CLIENT_RPC;
  return {
    userId,
    deviceId,
    client,
    lastExchange,
    send: (commands) =>
      callServer(deps, ApplyCommands.name, { [ApplyCommands.args.commands]: commands }),
    register: async (row) => {
      const call = await callServer(deps, RegisterDevice.name, {
        [RegisterDevice.args.deviceId]: deviceId,
        [RegisterDevice.args.settings]: row,
      });
      if (!call.ok) throw new Error(`the registration failed (${call.failure})`);
      return registerDeviceAnswerSchema.parse(call.data).open;
    },
  };
};
