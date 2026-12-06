import type { SupabaseClient } from '@supabase/supabase-js';
import type { Device, TableName } from '@tally/shared/model';

import { primaryKeyOf } from '../db/table-schemas';
import type { InvokeFunction } from './apply-commands-transport';
import { COMMAND_LOG_TABLE, DEVICES_TABLE } from './constants';
import type { SelectResult, SelectSince } from './pull';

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
  readonly selectSince: SelectSince;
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

export const createSupabaseGateway = (client: SupabaseClient): SyncGateway => ({
  invoke: async (name, body) => client.functions.invoke(name, { body: body as object }),
  selectSince: async (table, since) => {
    const query = client.from(table).select('*');
    const { data, error } = await (since === null ? query : query.gt(UPDATED_AT, since));
    return error ? { ok: false, detail: error.message } : { ok: true, rows: data };
  },
  selectByIds: async (table, ids) => {
    const { data, error } = await client.from(table).select('*').in(primaryKeyOf(table), ids);
    return error ? { ok: false, detail: error.message } : { ok: true, rows: data };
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
