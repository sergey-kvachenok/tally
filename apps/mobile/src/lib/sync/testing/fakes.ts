import type { Command } from '@tally/shared/commands';
import { COMMAND_RESULT, DEVICE_PLATFORM } from '@tally/shared/model';
import type { PageWindow } from '../pull-pages';
import { isoAfter, TEST_NOW } from '@tally/shared/testing';

import type { CommandOutcome, InvokeFunction } from '../apply-commands-transport';
import type { InstallInfo } from '../device-registration';
import type { DeviceRegistration, ForeignCommandListener } from '../supabase-gateway';
import type { Timers } from '../../runtime/system-timers';

// Test doubles at the supabase-js boundary: a gateway whose network can be switched off,
// whose server answers per command, and timers the test runs by hand.

export const TEST_INSTALL: InstallInfo = { platform: DEVICE_PLATFORM.Android, appVersion: '1.0.0' };

export const networkError = (): Error =>
  Object.assign(new Error('Failed to send a request to the Edge Function'), {
    name: 'FunctionsFetchError',
  });

export type FakeServer = {
  online: boolean;
  received: Command[];
  calls: number;
  answer: (command: Command) => CommandOutcome;
  /** Server rows per table, and the command_log rows of every device under 'command_log'. */
  rows: Record<string, readonly Record<string, unknown>[]>;
  /** What sync_pull_bound answers. */
  bound: string;
  /** Every page read: its scope (table or command_log) and window. */
  pages: { scope: string; window: PageWindow }[];
  /** Runs after each page is answered (a write landing between two page requests). */
  afterPage: (scope: string) => void;
  listener: ForeignCommandListener | null;
  /** Selects fail although the Edge Function answers (a discard or pull that breaks). */
  selectsFail: boolean;
  /** Every devices upsert the server accepted, in order. */
  devices: DeviceRegistration[];
  /** The Edge Function call throws this (a transport that breaks) instead of answering. */
  throws: Error | null;
  /**
   * Requests arrive without the user's token (the anon key): RLS shows no rows, so selects
   * answer [] and the Edge Function refuses the call.
   */
  anonymous: boolean;
  /** Realtime subscriptions alive now. */
  subscriptions: number;
};

/** The fake server's clock unless a test sets one: a day after TEST_NOW. */
const FAKE_SERVER_NOW = isoAfter(TEST_NOW, 86_400);

const applied = (command: Command): CommandOutcome => ({
  commandId: command.commandId,
  result: COMMAND_RESULT.Applied,
});

export const createFakeServer = (): FakeServer => ({
  online: false,
  received: [],
  calls: 0,
  answer: applied,
  rows: {},
  bound: FAKE_SERVER_NOW,
  pages: [],
  afterPage: () => undefined,
  listener: null,
  selectsFail: false,
  devices: [],
  throws: null,
  anonymous: false,
  subscriptions: 0,
});

export const fakeInvoke =
  (server: FakeServer): InvokeFunction =>
  (_name, body) => {
    server.calls += 1;
    if (server.throws !== null) return Promise.reject(server.throws);
    if (!server.online) return Promise.resolve({ data: null, error: networkError() });
    if (server.anonymous) return Promise.resolve({ data: null, error: new Error('401') });
    const { commands } = body as { commands: Command[] };
    server.received.push(...commands);
    return Promise.resolve({ data: { results: commands.map(server.answer) }, error: null });
  };

export type ManualTimers = Timers & {
  readonly pending: () => readonly number[];
  readonly runNext: () => void;
};

/** Timers that fire only when the test says so. */
export const manualTimers = (): ManualTimers => {
  let next = 0;
  const queue = new Map<number, { run: () => void; ms: number }>();
  return {
    set: (run, ms) => {
      next += 1;
      queue.set(next, { run, ms });
      return next;
    },
    clear: (handle) => {
      queue.delete(handle as number);
    },
    pending: () => [...queue.values()].map((t) => t.ms),
    runNext: () => {
      const [first] = queue.entries();
      if (!first) return;
      queue.delete(first[0]);
      first[1].run();
    },
  };
};

/** Microtask turns settle waits: enough for send, discard and pull to finish. */
const SETTLE_TURNS = 100;

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < SETTLE_TURNS; i += 1) await Promise.resolve();
};
