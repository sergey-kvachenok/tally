import type { TableName } from '@tally/shared/model';

import { SELECT_BY_IDS_CHUNK } from './constants';
import type { SelectResult } from './pull-pages';
import type { SelectByIds } from './supabase-gateway';

/** selectByIds in chunks of SELECT_BY_IDS_CHUNK ids; the first failure stops it. */
export const selectAllByIds = async (
  select: SelectByIds,
  table: TableName,
  ids: readonly string[],
): Promise<SelectResult> => {
  const rows: Readonly<Record<string, unknown>>[] = [];
  for (let from = 0; from < ids.length; from += SELECT_BY_IDS_CHUNK) {
    const chunk = await select(table, ids.slice(from, from + SELECT_BY_IDS_CHUNK));
    if (!chunk.ok) return chunk;
    rows.push(...chunk.rows);
  }
  return { ok: true, rows };
};
