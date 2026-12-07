import { COMMAND_RESULT, PHONE_ONLY_TABLES, type TableName } from '@tally/shared/model';

import { primaryKeyOf } from '../../db/table-schemas';
import { COMMAND_LOG_TABLE } from '../constants';
import type { PageWindow, SelectResult } from '../pull-pages';
import { requireSession, type SessionToken } from '../session-gateway';
import type { BearerGateway, SyncGateway } from '../supabase-gateway';
import { type FakeServer, fakeInvoke } from './fakes';

// The fake server behind the gateway. A request is the user's only with the access token
// the server accepts (FAKE_ACCESS_TOKEN) and while the server is not `anonymous`; otherwise
// it is answered as RLS answers the anon key: selects see no rows, the Edge Function, the
// device upsert and Realtime refuse. This anonymous mode follows the supabase-js and RLS
// behaviour as documented; it is not verified against a real server.

export const FAKE_ACCESS_TOKEN = 'access-token-of-the-stored-user';

type ServerRow = Readonly<Record<string, unknown>>;

const isAnonymous = (server: FakeServer, bearer: string): boolean =>
  server.anonymous || bearer !== FAKE_ACCESS_TOKEN;

const OFFLINE: SelectResult = { ok: false, detail: 'offline' };

/** Rows with (clock, key) > after and clock < before, ordered by (clock, key), limited. */
const page = (
  server: FakeServer,
  anonymous: boolean,
  scope: string,
  window: PageWindow,
  { rows, clock }: { rows: readonly ServerRow[]; clock: string },
): SelectResult => {
  server.pages.push({ scope, window });
  if (!server.online || server.selectsFail) return OFFLINE;
  if (anonymous) return { ok: true, rows: [] };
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

const selectByIds =
  (server: FakeServer): BearerGateway['selectByIds'] =>
  (bearer, table, ids) => {
    if (PHONE_ONLY_TABLES.has(table)) return Promise.resolve(missingTable(table));
    const key = primaryKeyOf(table);
    const rows = (server.rows[table] ?? []).filter((row) => ids.includes(String(row[key])));
    const answer: SelectResult = { ok: true, rows: isAnonymous(server, bearer) ? [] : rows };
    return Promise.resolve(server.online && !server.selectsFail ? answer : OFFLINE);
  };

/** The raw gateway over the fake server: every call names the token it sends. */
export const fakeBearerGateway = (server: FakeServer): BearerGateway => ({
  invoke: (bearer, name, body) =>
    isAnonymous(server, bearer)
      ? Promise.resolve({ data: null, error: new Error('401: not the user') })
      : fakeInvoke(server)(name, body),
  pullBound: () =>
    Promise.resolve(
      server.online && !server.selectsFail ? { ok: true, bound: server.bound } : OFFLINE,
    ),
  selectTablePage: (bearer, table, window) => {
    if (PHONE_ONLY_TABLES.has(table)) return Promise.resolve(missingTable(table));
    const rows = server.rows[table] ?? [];
    const anonymous = isAnonymous(server, bearer);
    return Promise.resolve(page(server, anonymous, table, window, { rows, clock: 'updated_at' }));
  },
  selectForeignCommands: (bearer, deviceId, window) => {
    const rows = (server.rows[COMMAND_LOG_TABLE] ?? []).filter(
      (row) => row.device_id !== deviceId && row.result === COMMAND_RESULT.Applied,
    );
    const anonymous = isAnonymous(server, bearer);
    const scope = { rows, clock: 'applied_at' };
    return Promise.resolve(page(server, anonymous, COMMAND_LOG_TABLE, window, scope));
  },
  selectByIds: selectByIds(server),
  upsertDevice: (bearer, device) => {
    if (!server.online) return Promise.resolve(OFFLINE);
    if (isAnonymous(server, bearer))
      return Promise.resolve({ ok: false, detail: 'RLS: not the user' });
    server.devices.push(device);
    return Promise.resolve({ ok: true });
  },
  subscribeForeignCommands: (_deviceId, onRecord) => {
    if (server.anonymous) return () => undefined;
    server.listener = onRecord;
    server.subscriptions += 1;
    return () => {
      server.listener = null;
      server.subscriptions -= 1;
    };
  },
});

const ALWAYS_THE_USER: SessionToken = () => Promise.resolve(FAKE_ACCESS_TOKEN);

/** The gateway sync sees: the fake server through the session check. */
export const fakeGateway = (server: FakeServer, token = ALWAYS_THE_USER): SyncGateway =>
  requireSession(fakeBearerGateway(server), token);
