import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import { camelizeRecord, camelOf } from '../db/row-mapper';
import { primaryKeyOf, ROW_SCHEMAS } from '../db/table-schemas';

// A server row (PostgREST / Realtime JSON, snake_case) as an upsert RowChange at the row's
// own client_ts, validated by the shared row schema. Server clocks the schema does not list
// (user_settings.updated_at) are kept for the mirror.

export type ServerRowResult =
  | { readonly ok: true; readonly change: RowChange; readonly updatedAt: string | null }
  | { readonly ok: false; readonly detail: string };

const CLOCK_KEYS = ['createdAt', 'updatedAt', 'clientTs'] as const;

export const serverRowChange = (
  table: TableName,
  raw: Readonly<Record<string, unknown>>,
): ServerRowResult => {
  const camel = camelizeRecord(raw);
  const parsed = ROW_SCHEMAS[table].safeParse(camel);
  if (!parsed.success) return { ok: false, detail: `${table}: ${parsed.error.message}` };
  const clocks = Object.fromEntries(
    CLOCK_KEYS.filter((key) => typeof camel[key] === 'string').map((key) => [key, camel[key]]),
  );
  const row = { ...parsed.data, ...clocks };
  const updatedAt = typeof camel.updatedAt === 'string' ? camel.updatedAt : null;
  const clientTs = typeof camel.clientTs === 'string' ? camel.clientTs : updatedAt;
  if (clientTs === null) return { ok: false, detail: `${table}: row without client_ts` };
  const id = String(row[camelOf(primaryKeyOf(table))]);
  const change = { table, op: ROW_CHANGE_OP.Upsert, id, row, clientTs } as RowChange;
  return { ok: true, change, updatedAt };
};
