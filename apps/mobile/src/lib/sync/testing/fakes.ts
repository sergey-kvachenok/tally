import type { Command } from '@tally/shared/commands';
import {
  COMMAND_RESULT,
  DEVICE_PLATFORM,
  PHONE_ONLY_TABLES,
  type TableName,
} from '@tally/shared/model';
import { isoAfter, TEST_NOW } from '@tally/shared/testing';

import { primaryKeyOf } from '../../db/table-schemas';
import type { CommandOutcome, InvokeFunction } from '../apply-commands-transport';
import { COMMAND_LOG_TABLE } from '../constants';
import type { PageWindow, SelectResult } from '../pull-pages';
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

type ServerRow = Readonly<Record<string, unknown>>;

/** Rows with (clock, key) > after and clock < before, ordered by (clock, key), limited. */
const page = (
  server: FakeServer,
  scope: string,
  window: PageWindow,
  rows: readonly ServerRow[],
  clock: string,
): SelectResult => {
  server.pages.push({ scope, window });
  if (!server.online || server.selectsFail) return { ok: false, detail: 'offline' };
  if (server.anonymous) return { ok: true, rows: [] };
  const at = (row: ServerRow): string => String(row[clock]);
  const keyOf = (row: ServerRow): string => String(row.id ?? row.user_id ?? row.command_id);
  const { after, before, limit } = window;
  const isAfter = (row: ServerRow): boolean =>
    after === null || at(row) > after.at || (at(row) === after.at && keyOf(row) > after.key);
  const inWindow = rows
    .filter((row) => isAfter(row) && at(row) < before)
    .sort((a, b) => at(a).localeCompare(at(b)) || keyOf(a).localeCompare(keyOf(b)));
  const answer: SelectResult = { ok: true, rows: inWindow.slice(0, limit) };
  server.afterPage(scope);
  return answer;
};

/** What PostgREST answers for a table the server does not have (a phone-only table). */
const missingTable = (table: TableName): SelectResult => ({
  ok: false,
  detail: `PGRST205: Could not find the table 'public.${table}' in the schema cache`,
});

export const fakeGateway = (server: FakeServer): SyncGateway => ({
  invoke: fakeInvoke(server),
  pullBound: () =>
    Promise.resolve(
      server.online && !server.selectsFail
        ? { ok: true, bound: server.bound }
        : { ok: false, detail: 'offline' },
    ),
  selectTablePage: (table, window) =>
    Promise.resolve(
      PHONE_ONLY_TABLES.has(table)
        ? missingTable(table)
        : page(server, table, window, server.rows[table] ?? [], 'updated_at'),
    ),
  selectForeignCommands: (deviceId, window) => {
    const log = (server.rows[COMMAND_LOG_TABLE] ?? []).filter(
      (row) => row.device_id !== deviceId && row.result === COMMAND_RESULT.Applied,
    );
    return Promise.resolve(page(server, COMMAND_LOG_TABLE, window, log, 'applied_at'));
  },
  selectByIds: (table, ids) => {
    if (PHONE_ONLY_TABLES.has(table)) return Promise.resolve(missingTable(table));
    const key = primaryKeyOf(table);
    const rows = (server.rows[table] ?? []).filter((row) => ids.includes(String(row[key])));
    const answer: SelectResult = { ok: true, rows: server.anonymous ? [] : rows };
    const offline: SelectResult = { ok: false, detail: 'offline' };
    return Promise.resolve(server.online && !server.selectsFail ? answer : offline);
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

/** Microtask turns settle waits: enough for send, discard and pull to finish. */
const SETTLE_TURNS = 100;

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < SETTLE_TURNS; i += 1) await Promise.resolve();
};
