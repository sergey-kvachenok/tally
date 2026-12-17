import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import { primaryKeyOf } from '../db/table-schemas';
import { selectAllByIds } from './select-all-by-ids';
import { serverRowChange } from './server-row';
import type { SelectByIds } from './supabase-gateway';

// The server's copies of rows the phone names by id, as changes that make each local row
// exactly the server's (delete, then upsert: clocks included), or delete it when the server
// has none. A discard of the refused commands and deferred rows share it.

export type ServerCopiesDeps = {
  readonly selectByIds: SelectByIds;
  /** A server row the phone cannot read: left as it is locally; the caller decides to report. */
  readonly onUnreadable: (table: TableName, id: string, detail: string) => void;
};

/** ids: id → clientTs used for the delete of a row the server no longer has. */
export const serverCopies = async (
  deps: ServerCopiesDeps,
  table: TableName,
  ids: ReadonlyMap<string, string>,
): Promise<RowChange[] | string> => {
  const result = await selectAllByIds(deps.selectByIds, table, [...ids.keys()]);
  if (!result.ok) return result.detail;
  const changes: RowChange[] = [];
  const answered = new Set(result.rows.map((raw) => String(raw[primaryKeyOf(table)])));
  for (const raw of result.rows) {
    const row = serverRowChange(table, raw);
    if (!row.ok) deps.onUnreadable(table, String(raw[primaryKeyOf(table)]), row.detail);
    else {
      const { id, clientTs } = row.change;
      changes.push({ table, op: ROW_CHANGE_OP.Delete, id, clientTs }, row.change);
    }
  }
  for (const [id, clientTs] of ids) {
    if (!answered.has(id)) changes.push({ table, op: ROW_CHANGE_OP.Delete, id, clientTs });
  }
  return changes;
};
