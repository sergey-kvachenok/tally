import { type CommandOutcome, registerDeviceAnswerSchema } from '@tally/shared/commands';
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
import { outcomesOf } from '../tests/write-path';
import { CheckError, printableCode } from './check-error';
import type { LiveTarget } from './live-target';

// A test account of the live check and its phone's way to the server: the app's own client
// (createServerClient) and its one way to call it (callServer), over the real network. Only the
// session storage is in memory. The caller records every account on the server (live-run.ts) to have
// it removed; one whose sign-up got no answer cannot be, and the failure says so.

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
  const { data, error } = await client.auth.signInAnonymously();
  if (error !== null && lastExchange() !== null) {
    const { status, code } = error;
    throw new CheckError(
      `the sign-up failed (status ${String(status)}, code ${printableCode(code)})`,
    );
  }
  const user = uuidSchema.safeParse(data.user?.id);
  if (!user.success) {
    throw new CheckError('the sign-up got no answer: an account without a phone may be left');
  }
  const userId = user.data;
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
      if (!call.ok) throw new CheckError(`the registration failed (${call.failure})`);
      return registerDeviceAnswerSchema.parse(call.data).open;
    },
  };
};

/** The outcomes of the server's answer to `commands`, held to the shared answer rules. */
export const readOutcomes = (
  commands: readonly unknown[],
  answer: unknown,
): readonly CommandOutcome[] => {
  try {
    return outcomesOf(commands, answer);
  } catch {
    throw new CheckError('expected: an answer the shared rules accept');
  }
};
