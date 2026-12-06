import type { Command } from '@tally/shared/commands';
import { COMMAND_RESULT, DEVICE_PLATFORM } from '@tally/shared/model';

import { primaryKeyOf } from '../../db/table-schemas';
import type { CommandOutcome, InvokeFunction } from '../apply-commands-transport';
import type { SelectResult } from '../pull';
import type { InstallInfo } from '../device-registration';
import type { DeviceRegistration, ForeignCommandListener, SyncGateway } from '../supabase-gateway';
import type { Timers } from '../sync-scheduler';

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
  rows: Record<string, readonly Record<string, unknown>[]>;
  sinceSeen: (string | null)[];
  listener: ForeignCommandListener | null;
  /** Selects fail although the Edge Function answers (a repair or pull that breaks). */
  selectsFail: boolean;
  /** Every devices upsert the server accepted, in order. */
  devices: DeviceRegistration[];
};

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
  sinceSeen: [],
  listener: null,
  selectsFail: false,
  devices: [],
});

export const fakeInvoke =
  (server: FakeServer): InvokeFunction =>
  (_name, body) => {
    server.calls += 1;
    if (!server.online) return Promise.resolve({ data: null, error: networkError() });
    const { commands } = body as { commands: Command[] };
    server.received.push(...commands);
    return Promise.resolve({ data: { results: commands.map(server.answer) }, error: null });
  };

export const fakeGateway = (server: FakeServer): SyncGateway => ({
  invoke: fakeInvoke(server),
  selectSince: (table, since) => {
    server.sinceSeen.push(since);
    const result: SelectResult = server.online
      ? { ok: true, rows: server.rows[table] ?? [] }
      : { ok: false, detail: 'offline' };
    return Promise.resolve(result);
  },
  selectByIds: (table, ids) => {
    const key = primaryKeyOf(table);
    const rows = (server.rows[table] ?? []).filter((row) => ids.includes(String(row[key])));
    const result: SelectResult =
      server.online && !server.selectsFail ? { ok: true, rows } : { ok: false, detail: 'offline' };
    return Promise.resolve(result);
  },
  upsertDevice: (device) => {
    if (!server.online) return Promise.resolve({ ok: false, detail: 'offline' });
    server.devices.push(device);
    return Promise.resolve({ ok: true });
  },
  subscribeForeignCommands: (_deviceId, onRecord) => {
    server.listener = onRecord;
    return () => {
      server.listener = null;
    };
  },
});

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

/** Microtask turns settle waits: enough for send, repair and pull to finish. */
const SETTLE_TURNS = 100;

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < SETTLE_TURNS; i += 1) await Promise.resolve();
};
