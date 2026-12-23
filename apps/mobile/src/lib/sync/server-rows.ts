import { ROW_CHANGE_OP, type StoredRow } from '@tally/shared/commands';
import {
  camelOf,
  ROW_SCHEMAS,
  STORAGE_KIND,
  storageOf,
  TABLE_KEY,
  TABLE_OPS,
  type TableName,
} from '@tally/shared/model';
import { z } from 'zod';

import { primaryKeyOf } from '../db/table-schemas';
import { classifyCall, type StopClass, SYNC_CLASS, SYNC_PHASE } from './outcome-class';
import { readRows, type RowsAnswer, type ServerCallDeps } from './server-call';

// The server's rows in the phone's form (decisions/offline.md, "The user decides about a refusal"):
// all the rows asked for, or a failure. An answer that is not certainly complete is one: a row the
// schema refuses, another row, a count that says more. A row that is missing from a complete answer is
// one the account has not, where a command makes the rows of the table; of a table whose rows no
// command makes the account has every row, so there the answer is not complete either.

type ServerRows =
  | { readonly ok: true; readonly rows: ReadonlyMap<string, StoredRow> }
  | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

const fieldsSchema = z.array(z.record(z.string(), z.unknown()));

type CountedRows =
  | { readonly ok: true; readonly rows: z.infer<typeof fieldsSchema> }
  | { readonly ok: false; readonly why: string };

/** The rows of a read's answer when they are all the server counted: a row limit gives fewer. */
export const countedRowsOf = (data: unknown): CountedRows => {
  const { rows, count } = data as RowsAnswer;
  const parsed = fieldsSchema.safeParse(rows);
  if (!parsed.success) return { ok: false, why: 'the answer is not a list of rows' };
  return count === parsed.data.length
    ? { ok: true, rows: parsed.data }
    : { ok: false, why: 'not every row was given' };
};

/** An instant as PostgREST writes it (an offset, no trailing zeros) in the stored form. */
const storedInstant = (value: unknown): unknown => {
  const at = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isNaN(at) ? value : new Date(at).toISOString();
};

/** A server row in the phone's form; what the phone does not keep is left out. */
const storedRowOf = (table: TableName, columns: Readonly<Record<string, unknown>>) => {
  const shape: Readonly<Record<string, z.ZodType>> = ROW_SCHEMAS[table].shape;
  const fields = Object.entries(columns).map(([column, value]) => {
    const name = camelOf(column);
    const field = shape[name];
    const isInstant = field !== undefined && storageOf(field).kind === STORAGE_KIND.Timestamp;
    return [name, isInstant ? storedInstant(value) : value] as const;
  });
  return ROW_SCHEMAS[table].safeParse(Object.fromEntries(fields));
};

const incomplete = (table: TableName, why: string): ServerRows => ({
  ok: false,
  cls: SYNC_CLASS.Malformed,
  detail: `${table}: ${why}`,
});

/** Whether an account may have no row the phone has: only a command that never reached it made one. */
const mayBeMissing = (table: TableName): boolean =>
  (TABLE_OPS[table] as readonly string[]).includes(ROW_CHANGE_OP.Upsert);

/** The rows of `table` with the keys `ids` the account has, by key, or a failure. */
export const readServerRows = async (
  deps: ServerCallDeps,
  table: TableName,
  ids: readonly string[],
): Promise<ServerRows> => {
  const call = await readRows(deps, table, primaryKeyOf(table), ids);
  if (!call.ok) {
    return { ok: false, cls: classifyCall(SYNC_PHASE.Discard, call, 0), detail: call.detail };
  }
  const answer = countedRowsOf(call.data);
  if (!answer.ok) return incomplete(table, answer.why);
  const rows = new Map<string, StoredRow>();
  for (const columns of answer.rows) {
    const row = storedRowOf(table, columns);
    if (!row.success) return incomplete(table, 'a row is not one the phone can store');
    const stored: StoredRow = row.data;
    rows.set(String(stored[TABLE_KEY[table]]), stored);
  }
  if (rows.size !== answer.rows.length || ![...rows.keys()].every((id) => ids.includes(id))) {
    return incomplete(table, 'a row nobody asked for');
  }
  return rows.size === ids.length || mayBeMissing(table)
    ? { ok: true, rows }
    : incomplete(table, 'a row asked for is missing');
};
