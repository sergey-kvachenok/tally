import type { SupabaseClient } from '@supabase/supabase-js';

import type { InvokeFunction } from './apply-commands-transport';
import { COMMAND_LOG_TABLE } from './constants';
import type { SelectSince } from './pull';

// supabase-js behind the three calls sync makes, so every other sync module is testable
// with a plain object: the Edge Function call, the pull select and the Realtime channel.

export type ForeignCommandListener = (record: unknown) => void;

export type SyncGateway = {
  readonly invoke: InvokeFunction;
  readonly selectSince: SelectSince;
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
