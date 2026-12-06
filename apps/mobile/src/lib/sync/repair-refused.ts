import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import {
  readPendingTouched,
  readRefusedEntries,
  type RefusedEntry,
  removeFromOutbox,
} from '../db/outbox';
import { primaryKeyOf } from '../db/table-schemas';
import { touchedKey } from '../db/touched-rows';
import { writeRowChanges } from '../db/write-row-changes';
import { serverRowChange } from './server-row';
import type { SelectByIds } from './supabase-gateway';

// A refused command keeps nothing of its optimistic apply: every row it wrote locally is
// replaced by the server's copy (deleted when the server has none). Rows a still-pending
// command wrote are left alone; their own confirmation and the next pull reconcile them.
// Only after the repair is written does the refusal leave the outbox and get reported.

export type RepairDeps = {
  readonly db: LocalDb;
  readonly selectByIds: SelectByIds;
  /** Once per refused command, after its rows were repaired. */
  readonly onRepaired: (entry: RefusedEntry) => void;
  /** A server row the phone cannot read: left as it is locally, reported. */
  readonly onUnreadable: (detail: string) => void;
};

export type RepairResult =
  | { readonly ok: true; readonly repaired: number }
  | { readonly ok: false; readonly detail: string };

type Wanted = Map<TableName, Map<string, string>>;

/** Per table: touched id → clientTs of the latest refusal that wrote it. */
const wantedRows = (entries: readonly RefusedEntry[]): Wanted => {
  const wanted: Wanted = new Map();
  for (const entry of entries) {
    for (const { table, id } of entry.touched) {
      const ids = wanted.get(table) ?? new Map<string, string>();
      ids.set(id, entry.clientTs);
      wanted.set(table, ids);
    }
  }
  return wanted;
};

/** Delete then upsert: the local row becomes exactly the server's copy, clocks included. */
const serverCopies = async (
  deps: RepairDeps,
  table: TableName,
  ids: ReadonlyMap<string, string>,
): Promise<RowChange[] | string> => {
  const result = await deps.selectByIds(table, [...ids.keys()]);
  if (!result.ok) return result.detail;
  const changes: RowChange[] = [];
  const answered = new Set(result.rows.map((raw) => String(raw[primaryKeyOf(table)])));
  for (const raw of result.rows) {
    const row = serverRowChange(table, raw);
    if (!row.ok) deps.onUnreadable(row.detail);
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

/** Repairs every refused entry of the outbox. Never rejects. */
export const repairRefused = async (deps: RepairDeps): Promise<RepairResult> => {
  try {
    const entries = readRefusedEntries(deps.db);
    if (entries.length === 0) return { ok: true, repaired: 0 };
    const changes: RowChange[] = [];
    for (const [table, ids] of wantedRows(entries)) {
      const copies = await serverCopies(deps, table, ids);
      if (typeof copies === 'string') return { ok: false, detail: copies };
      changes.push(...copies);
    }
    deps.db.transaction(() => {
      // Read inside the transaction: a dispatch during the selects may have touched a row.
      const pending = readPendingTouched(deps.db);
      writeRowChanges(
        deps.db,
        changes.filter((c) => !pending.has(touchedKey(c))),
      );
      removeFromOutbox(
        deps.db,
        entries.map((e) => e.commandId),
      );
    });
    entries.forEach(deps.onRepaired);
    return { ok: true, repaired: entries.length };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
