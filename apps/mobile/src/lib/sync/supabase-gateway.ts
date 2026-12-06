import type { SupabaseClient } from '@supabase/supabase-js';
import { COMMAND_RESULT, type Device, type TableName } from '@tally/shared/model';

import { primaryKeyOf } from '../db/table-schemas';
import type { InvokeFunction } from './apply-commands-transport';
import { COMMAND_LOG_TABLE, DEVICES_TABLE, SERVER_TIME_FUNCTION } from './constants';
import type { ReadServerTime } from './pull';
import type { SelectForeignCommands } from './pull-command-log';
import type { SelectResult } from './pull-pages';
import type { SelectTablePage } from './pull-tables';

// supabase-js behind the calls sync makes, so every other sync module is testable with a
// plain object: the Edge Function call, the pull and repair selects, the device upsert and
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

export type SyncGateway = {
  readonly invoke: InvokeFunction;
  readonly serverTime: ReadServerTime;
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

const answerOf = (data: Rows | null, error: { message: string } | null): SelectResult =>
  error ? { ok: false, detail: error.message } : { ok: true, rows: data ?? [] };

export const createSupabaseGateway = (client: SupabaseClient): SyncGateway => ({
  invoke: async (name, body) => client.functions.invoke(name, { body: body as object }),
  serverTime: async () => {
    const answer: { data: unknown; error: { message: string } | null } =
      await client.rpc(SERVER_TIME_FUNCTION);
    const { data, error } = answer;
    if (error) return { ok: false, detail: error.message };
    return typeof data === 'string'
      ? { ok: true, now: data }
      : { ok: false, detail: 'no server time' };
  },
  selectTablePage: async (table, { after, until, from, to }) => {
    const query = client.from(table).select('*').lte(UPDATED_AT, until);
    const { data, error } = await (after === null ? query : query.gt(UPDATED_AT, after))
      .order(UPDATED_AT)
      .order(primaryKeyOf(table))
      .range(from, to);
    return answerOf(data, error);
  },
  selectForeignCommands: async (deviceId, { after, until, from, to }) => {
    const query = client
      .from(COMMAND_LOG_TABLE)
      .select(`${COMMAND_ID}, ${DEVICE_ID}, ${RESULT}, ${APPLIED_AT}, payload`)
      .neq(DEVICE_ID, deviceId)
      .eq(RESULT, COMMAND_RESULT.Applied)
      .lte(APPLIED_AT, until);
    const { data, error } = await (after === null ? query : query.gt(APPLIED_AT, after))
      .order(APPLIED_AT)
      .order(COMMAND_ID)
      .range(from, to);
    return answerOf(data, error);
  },
  selectByIds: async (table, ids) => {
    const { data, error } = await client.from(table).select('*').in(primaryKeyOf(table), ids);
    return answerOf(data, error);
  },
  upsertDevice: async (device) => {
    const { error } = await client.from(DEVICES_TABLE).upsert({
      id: device.id,
      user_id: device.userId,
      platform: device.platform,
      app_version: device.appVersion,
      last_seen_at: device.lastSeenAt,
    });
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
