import { ROW_CHANGE_OP, type RowWrite, type StoredRow } from '@tally/shared/commands';
import { ROW_SCHEMAS, TABLE_CASCADE, type TableName, TIMESTAMP_MIN } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import {
  decodeEntries,
  insertOutboxRows,
  readOutboxEntries,
  readRefusedRows,
  removeFromOutbox,
} from '../db/outbox';
import { OUTBOX_COLUMN as C } from '../db/schema/local';
import { readStoredRows, writeRowChanges } from '../db/write-row-changes';
import { rowKeyOf, type TouchedRow, touchedRowsOf } from '../store/touched-rows';
import { isOfKnownTable, type KnownChange } from './known-change';
import { type StopClass, SYNC_CLASS } from './outcome-class';
import type { ServerCallDeps } from './server-call';
import { readServerRows } from './server-rows';

// «Убрать» and its «Отменить» (decisions/offline.md, "The user decides about a refusal"). The rows
// the refused commands wrote become the server's copies with the row changes of the commands still
// waiting replayed over them: what the server will hold once those are sent. Everything is
// written in one transaction, and only if what the read was made for still holds.

export type DiscardDeps = {
  readonly db: LocalDb;
  readonly call: ServerCallDeps;
  /** Sync.batchesSent (sync-pass.ts). */
  readonly batchesSent: () => number;
};

export type DiscardResult =
  | {
      readonly ok: true;
      /** How many commands were discarded; 0 when none was refused, and nothing was done. */
      readonly count: number;
      /** «Отменить»: puts the rows and the refused commands back exactly, or changes nothing (false). */
      readonly undo: () => boolean;
      /** Whether `undo` works only while nothing is sent: a waiting command wrote the same field. */
      readonly isUndoneBySending: boolean;
    }
  /** Nothing changed; `cls` is null when the queue moved on during the read. */
  | { readonly ok: false; readonly cls: StopClass | null; readonly detail: string };

type Queued = { readonly id: string; readonly changes: readonly KnownChange[] };
type Refusal = {
  readonly refusedIds: readonly string[];
  /** The rows the refused commands wrote. */
  readonly rows: readonly TouchedRow[];
  /** What the refused and the waiting commands write to those rows; each list in send order. */
  readonly refused: readonly Queued[];
  readonly waiting: readonly Queued[];
  /** The rows a waiting command deletes, by their keys, whether a refused one wrote them or not. */
  readonly deleted: ReadonlySet<string>;
};
type RefusalRead =
  | { readonly ok: true; readonly refusal: Refusal }
  | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

const readRefusal = (db: LocalDb): RefusalRead => {
  const corrupt = (detail: string): RefusalRead => ({
    ok: false,
    cls: SYNC_CLASS.LocalCorrupt,
    detail,
  });
  const refusedIds = readRefusedRows(db).map((row) => String(row[C.commandId]));
  const decoded = decodeEntries(readOutboxEntries(db));
  if (!decoded.ok) return corrupt(decoded.detail);
  const queued: Queued[] = [];
  for (const { commandId, changes } of decoded.commands) {
    if (!changes.every(isOfKnownTable)) {
      return corrupt(`${commandId}: a change of a table the phone has not`);
    }
    queued.push({ id: commandId, changes });
  }
  const isRefused = ({ id }: Queued): boolean => refusedIds.includes(id);
  const refused = queued.filter(isRefused);
  const rows = touchedRowsOf(refused.flatMap(({ changes }) => changes));
  const keys = new Set(rows.map(rowKeyOf));
  const allWaiting = queued.filter((command) => !isRefused(command));
  const deleted = new Set(
    allWaiting
      .flatMap(({ changes }) => changes)
      .filter(({ op }) => op === ROW_CHANGE_OP.Delete)
      .map(rowKeyOf),
  );
  const waiting = allWaiting
    .map(({ id, changes }) => ({ id, changes: changes.filter((c) => keys.has(rowKeyOf(c))) }))
    .filter(({ changes }) => changes.length > 0);
  return { ok: true, refusal: { refusedIds, rows, refused, waiting, deleted } };
};

/** What `get` gives for each row, by its key. */
const byRow = <T>(rows: readonly TouchedRow[], get: (row: TouchedRow) => T): Map<string, T> =>
  new Map(rows.map((row) => [rowKeyOf(row), get(row)]));

const idsByTable = (rows: readonly TouchedRow[]): ReadonlyMap<TableName, readonly string[]> => {
  const tables = new Map<TableName, readonly string[]>();
  for (const { table, id } of rows) tables.set(table, [...(tables.get(table) ?? []), id]);
  return tables;
};

type RowsByKey = ReadonlyMap<string, StoredRow | undefined>;

/** The phone's rows now, a missing one as undefined. */
const localRows = (db: LocalDb, rows: readonly TouchedRow[]): RowsByKey => {
  const stored = new Map(
    [...idsByTable(rows)].map(([table, ids]) => [table, readStoredRows(db, table, ids)]),
  );
  return byRow(rows, ({ table, id }) => stored.get(table)?.get(id));
};

const serverRows = async (
  call: ServerCallDeps,
  rows: readonly TouchedRow[],
): Promise<
  { readonly ok: true; readonly rows: RowsByKey } | Extract<DiscardResult, { ok: false }>
> => {
  const copies = new Map<string, ReadonlyMap<string, StoredRow>>();
  for (const [table, ids] of idsByTable(rows)) {
    const read = await readServerRows(call, table, ids);
    if (!read.ok) return read;
    copies.set(table, read.rows);
  }
  return { ok: true, rows: byRow(rows, ({ table, id }) => copies.get(table)?.get(id)) };
};

/**
 * Makes each row exactly the given one, or takes it away when there is none. It goes first, since a
 * merge would keep its later clocks.
 */
const replacing = (rows: readonly TouchedRow[], by: RowsByKey): readonly RowWrite[] =>
  rows.flatMap((touched) => {
    const row = by.get(rowKeyOf(touched));
    // A delete reads no clock (mergeRowChange); a row that is not there has none.
    const clientTs = row === undefined ? TIMESTAMP_MIN : String(row.clientTs);
    const removed = { ...touched, op: ROW_CHANGE_OP.Delete, clientTs };
    // A stored row has the shape of its table's schema.
    return (
      row === undefined
        ? [removed]
        : [removed, { ...touched, op: ROW_CHANGE_OP.Upsert, row, clientTs }]
    ) as RowWrite[];
  });

/** The fields a change writes: those it names, or the whole row. */
const fieldsOf = (change: KnownChange): readonly string[] =>
  Object.keys('patch' in change ? change.patch : ROW_SCHEMAS[change.table].shape);

/** Whether a waiting command writes a field a refused one wrote. */
const isOverwritten = ({ refused, waiting }: Refusal): boolean => {
  const cells = (commands: readonly Queued[]): readonly string[] =>
    commands.flatMap(({ changes }) =>
      changes.flatMap((change) => fieldsOf(change).map((field) => `${rowKeyOf(change)}:${field}`)),
    );
  const written = new Set(cells(refused));
  return cells(waiting).some((cell) => written.has(cell));
};

const isSame = (a: RowsByKey, b: RowsByKey): boolean =>
  JSON.stringify([...a]) === JSON.stringify([...b]);

/**
 * The server's copies without the rows it deletes with a row a waiting command deletes (TABLE_CASCADE),
 * a set with its exercise: those the phone did not know of too.
 */
const withoutCascaded = ({ rows, deleted }: Refusal, copies: RowsByKey): RowsByKey =>
  byRow(rows, (row) => {
    const copy = copies.get(rowKeyOf(row));
    const parents: Readonly<Record<string, TableName>> = TABLE_CASCADE[row.table];
    const isDeleted = Object.entries(parents).some(([field, table]) =>
      deleted.has(rowKeyOf({ table, id: String(copy?.[field]) })),
    );
    return isDeleted ? undefined : copy;
  });

/** The write of a discard, once the copies are there. */
const replace = (deps: DiscardDeps, asked: Refusal, copies: RowsByKey): DiscardResult => {
  const { db, batchesSent } = deps;
  const now = readRefusal(db);
  if (!now.ok) return now;
  const { refusal } = now;
  const stillWaiting = new Set(refusal.waiting.map(({ id }) => id));
  // A command confirmed meanwhile may be missing from a copy read before the server applied it.
  if (
    refusal.refusedIds.join() !== asked.refusedIds.join() ||
    asked.waiting.some(({ id }) => !stillWaiting.has(id))
  ) {
    return { ok: false, cls: null, detail: 'the queue moved on during the read' };
  }
  const { rows, refusedIds, waiting } = refusal;
  const before = localRows(db, rows);
  const commands = readRefusedRows(db);
  // Written by this phone's own appliers, and of tables it knows.
  const replayed = waiting.flatMap(({ changes }) => changes) as unknown as readonly RowWrite[];
  writeRowChanges(db, [...replacing(rows, withoutCascaded(refusal, copies)), ...replayed]);
  removeFromOutbox(db, refusedIds);
  const after = localRows(db, rows);
  const sentBefore = batchesSent();
  const isUndoneBySending = isOverwritten(refusal);
  const undo = (): boolean =>
    db.transaction(() => {
      // An edit made since would be lost under the rows of before it.
      if (!isSame(localRows(db, rows), after)) return false;
      // Sent again after it, the refused change would win on the server over the later one.
      if (isUndoneBySending && batchesSent() !== sentBefore) return false;
      writeRowChanges(db, replacing(rows, before));
      insertOutboxRows(db, commands);
      return true;
    });
  return { ok: true, count: refusedIds.length, undo, isUndoneBySending };
};

/** Rejects only when the phone's own SQLite fails; nothing has changed then. */
export const discardRefused = async (deps: DiscardDeps): Promise<DiscardResult> => {
  const asked = readRefusal(deps.db);
  if (!asked.ok) return asked;
  if (asked.refusal.refusedIds.length === 0) {
    return { ok: true, count: 0, undo: () => false, isUndoneBySending: false };
  }
  const copies = await serverRows(deps.call, asked.refusal.rows);
  if (!copies.ok) return copies;
  return deps.db.transaction(() => replace(deps, asked.refusal, copies.rows));
};
