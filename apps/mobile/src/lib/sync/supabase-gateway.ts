import type { SupabaseClient } from '@supabase/supabase-js';
import { COMMAND_RESULT, type Device, type TableName } from '@tally/shared/model';

import { primaryKeyOf } from '../db/table-schemas';
import type { InvokeFunction } from './apply-commands-transport';
import { COMMAND_LOG_TABLE, DEVICES_TABLE, PULL_BOUND_FUNCTION } from './constants';
import type { ReadPullBound } from './pull';
import type { SelectForeignCommands } from './pull-command-log';
import type { PullCursor, SelectResult } from './pull-pages';
import type { SelectTablePage } from './pull-tables';

// supabase-js behind the calls sync makes, so every other sync module is testable with a
// plain object: the Edge Function call, the pull and discard selects, the device upsert and
// Realtime.

export type ForeignCommandListener = (record: unknown) => void;

/** The devices columns the phone writes; created_at / updated_at are the server's. */
export type DeviceRegistration = Pick<
  Device,
  'id' | 'userId' | 'platform' | 'appVersion' | 'lastSeenAt'
>;

/** Rows of `table` whose primary key is one of `ids` (RLS: the caller's own). */
export type SelectByIds = (table: TableName, ids: readonly string[]) => Promise<SelectResult>;

export type GatewayResult = { readonly ok: true } | { readonly ok: false; readonly detail: string };

/** A gateway call as the user: the same call with the access token it must send first. */
type AsUser<F> = F extends (...args: infer A) => infer R
  ? (bearer: string, ...args: A) => R
  : never;

/** Calls that read or write as the user; Realtime authenticates on its own socket. */
type UserCalls = Exclude<keyof SyncGateway, 'subscribeForeignCommands'>;

/**
 * The raw gateway: every user call sends `Authorization: Bearer <bearer>` itself (supabase-js
 * keeps an explicit header), so a session dropped after the check can never turn into the
 * anon key and RLS's "no rows". Only session-gateway.ts wraps it into a SyncGateway.
 */
export type BearerGateway = { readonly [K in UserCalls]: AsUser<SyncGateway[K]> } & Pick<
  SyncGateway,
  'subscribeForeignCommands'
>;

export type SyncGateway = {
  readonly invoke: InvokeFunction;
  readonly pullBound: ReadPullBound;
  readonly selectTablePage: SelectTablePage;
  readonly selectForeignCommands: SelectForeignCommands;
  readonly selectByIds: SelectByIds;
  /** Insert or refresh the devices row (upsert on id); RLS lets only its owner write it. */
  readonly upsertDevice: (device: DeviceRegistration) => Promise<GatewayResult>;
  /** command_log inserts of other devices; returns the unsubscribe. */
  readonly subscribeForeignCommands: (
    deviceId: string,
    onRecord: ForeignCommandListener,
  ) => () => void;
};

const UPDATED_AT = 'updated_at';
const APPLIED_AT = 'applied_at';
const COMMAND_ID = 'command_id';
const DEVICE_ID = 'device_id';
const RESULT = 'result';

type Rows = Extract<SelectResult, { ok: true }>['rows'];

/** PostgREST keyset filter (clock, key) > cursor; values quoted (timestamps hold ':' '.'). */
const afterFilter = (clock: string, key: string, { at, key: last }: PullCursor): string =>
  `${clock}.gt."${at}",and(${clock}.eq."${at}",${key}.gt."${last}")`;

const answerOf = (data: Rows | null, error: { message: string } | null): SelectResult =>
  error ? { ok: false, detail: error.message } : { ok: true, rows: data ?? [] };

const AUTHORIZATION = 'Authorization';
const bearerOf = (token: string): string => `Bearer ${token}`;

export const createSupabaseGateway = (client: SupabaseClient): BearerGateway => ({
  invoke: async (bearer, name, body) =>
    client.functions.invoke(name, {
      body: body as object,
      headers: { [AUTHORIZATION]: bearerOf(bearer) },
    }),
  pullBound: async (bearer) => {
    const answer: { data: unknown; error: { message: string } | null } = await client
      .rpc(PULL_BOUND_FUNCTION)
      .setHeader(AUTHORIZATION, bearerOf(bearer));
    const { data, error } = answer;
    if (error) return { ok: false, detail: error.message };
    return typeof data === 'string' ? { ok: true, bound: data } : { ok: false, detail: 'no bound' };
  },
  selectTablePage: async (bearer, table, { after, before, limit }) => {
    const key = primaryKeyOf(table);
    const query = client
      .from(table)
      .select('*')
      .setHeader(AUTHORIZATION, bearerOf(bearer))
      .lt(UPDATED_AT, before);
    const { data, error } = await (
      after === null ? query : query.or(afterFilter(UPDATED_AT, key, after))
    )
      .order(UPDATED_AT)
      .order(key)
      .limit(limit);
    return answerOf(data, error);
  },
  selectForeignCommands: async (bearer, deviceId, { after, before, limit }) => {
    const query = client
      .from(COMMAND_LOG_TABLE)
      .select(`${COMMAND_ID}, ${DEVICE_ID}, ${RESULT}, ${APPLIED_AT}, payload`)
      .setHeader(AUTHORIZATION, bearerOf(bearer))
      .neq(DEVICE_ID, deviceId)
      .eq(RESULT, COMMAND_RESULT.Applied)
      .lt(APPLIED_AT, before);
    const filtered = after === null ? query : query.or(afterFilter(APPLIED_AT, COMMAND_ID, after));
    const { data, error } = await filtered.order(APPLIED_AT).order(COMMAND_ID).limit(limit);
    return answerOf(data, error);
  },
  selectByIds: async (bearer, table, ids) => {
    const { data, error } = await client
      .from(table)
      .select('*')
      .setHeader(AUTHORIZATION, bearerOf(bearer))
      .in(primaryKeyOf(table), ids);
    return answerOf(data, error);
  },
  upsertDevice: async (bearer, device) => {
    const { error } = await client
      .from(DEVICES_TABLE)
      .upsert({
        id: device.id,
        user_id: device.userId,
        platform: device.platform,
        app_version: device.appVersion,
        last_seen_at: device.lastSeenAt,
      })
      .setHeader(AUTHORIZATION, bearerOf(bearer));
    return error ? { ok: false, detail: error.message } : { ok: true };
  },
  subscribeForeignCommands: (deviceId, onRecord) => {
    const channel = client
      .channel(`${COMMAND_LOG_TABLE}:${deviceId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: COMMAND_LOG_TABLE,
          filter: `device_id=neq.${deviceId}`,
        },
        (change) => {
          onRecord(change.new);
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  },
});
