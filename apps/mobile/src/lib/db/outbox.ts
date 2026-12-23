import { type SentCommand, sentCommandSchema } from '@tally/shared/commands';
import type { z } from 'zod';

import { keepClientTs } from './client-ts';
import type { LocalDb, SqlRow, SqlValue } from './local-db';
import {
  OUTBOX_COLUMN as C,
  OUTBOX_REPEATED_FIELDS,
  OUTBOX_SEND_ORDER,
  OUTBOX_TABLE,
  outboxSentSchema,
} from './schema/local';
import { chunked, sqlList, sqlTuples } from './sql-list';
import { nextSyncMetaCount, SYNC_META_KEY } from './sync-meta';

// The command outbox: unconfirmed commands as they are sent (envelope and row changes), in send
// order (OUTBOX_SEND_ORDER: clientTs, then the dispatch sequence `seq`). A command a rule
// refused is marked refused: it keeps its reason and stays on the phone until the user decides
// about it; nothing removes it on a server answer alone, and while one is there nothing is sent
// (decisions/offline.md, "Queue": the queue waits behind it).

/** The one spelling of "this outbox row is refused" (a rule refused it). */
const REFUSED_SQL = `${C.refusalReason} IS NOT NULL`;
/** Sendable: no refused row anywhere in the outbox. */
const SENDABLE_SQL = `NOT EXISTS (SELECT 1 FROM ${OUTBOX_TABLE} WHERE ${REFUSED_SQL})`;

/** What a send reads of a row, as SQLite gives it: nothing is trusted before decodeEntries. */
export type OutboxEntry = Readonly<Record<keyof z.infer<typeof outboxSentSchema>, SqlValue>>;

const SENT_FIELDS = Object.keys(outboxSentSchema.shape) as readonly (keyof OutboxEntry)[];

const entryOf = (row: SqlRow): OutboxEntry =>
  Object.fromEntries(SENT_FIELDS.map((field) => [field, row[C[field]] ?? null])) as OutboxEntry;

/** Sendable commands and the refused ones, from one statement. */
type OutboxCounts = { readonly pending: number; readonly refused: number };

/** A command as its row stores it. */
const envelopeOf = (command: SentCommand): string => JSON.stringify(command);

/** What one queued command writes, per column: the insert takes its columns and values from it. */
export const queuedRowOf = (
  command: SentCommand,
  seq: number,
): Readonly<Record<string, SqlValue>> => ({
  ...Object.fromEntries(OUTBOX_REPEATED_FIELDS.map((field) => [C[field], command[field]])),
  [C.seq]: seq,
  [C.envelope]: envelopeOf(command),
});

/**
 * Queues a command as it is sent, with the next dispatch sequence number, and records its clientTs as
 * the last one issued. Called inside the dispatch transaction, so a rolled-back gesture takes both
 * back too.
 */
export const enqueueCommand = (db: LocalDb, command: SentCommand): void => {
  const row = queuedRowOf(command, nextSyncMetaCount(db, SYNC_META_KEY.OutboxSeq));
  const columns = Object.keys(row);
  db.run(
    `INSERT INTO ${OUTBOX_TABLE} (${columns.join(', ')})
     VALUES (${sqlList(columns)}) ON CONFLICT (${C.commandId}) DO NOTHING`,
    Object.values(row),
  );
  keepClientTs(db, command.clientTs);
};

const SELECT_ENTRIES = `SELECT ${SENT_FIELDS.map((field) => C[field]).join(', ')} FROM ${OUTBOX_TABLE}`;

/** The next `size` entries in send order; none while a refused command waits. */
export const readOutboxBatch = (db: LocalDb, size: number): readonly OutboxEntry[] =>
  db
    .all(`${SELECT_ENTRIES} WHERE ${SENDABLE_SQL} ORDER BY ${OUTBOX_SEND_ORDER} LIMIT ?`, [size])
    .map(entryOf);

/** Every entry the outbox holds, a refused one included, in send order. */
export const readOutboxEntries = (db: LocalDb): readonly OutboxEntry[] =>
  db.all(`${SELECT_ENTRIES} ORDER BY ${OUTBOX_SEND_ORDER}`).map(entryOf);

/** The whole rows of the refused commands, in send order. */
export const readRefusedRows = (db: LocalDb): readonly SqlRow[] =>
  db.all(`SELECT * FROM ${OUTBOX_TABLE} WHERE ${REFUSED_SQL} ORDER BY ${OUTBOX_SEND_ORDER}`);

/** The commands whole rows hold (decodeEntries). */
export const decodeRows = (rows: readonly SqlRow[]): DecodedEntries =>
  decodeEntries(rows.map(entryOf));

/** Puts whole rows into the outbox, each at the place its columns give it; an absent one is null. */
export const insertOutboxRows = (db: LocalDb, rows: readonly SqlRow[]): void => {
  const columns = Object.values(C);
  for (const piece of chunked(rows)) {
    db.run(
      `INSERT INTO ${OUTBOX_TABLE} (${columns.join(', ')})
       VALUES ${sqlTuples(piece.length, columns.length)}`,
      piece.flatMap((row) => columns.map((column) => row[column] ?? null)),
    );
  }
};

/** Stores each queued command's envelope anew; its row's other columns stay as they are. */
export const rewriteEnvelopes = (db: LocalDb, commands: readonly SentCommand[]): void => {
  for (const piece of chunked(commands)) {
    db.run(
      `WITH rewritten (id, envelope) AS (VALUES ${sqlTuples(piece.length, 2)})
       UPDATE ${OUTBOX_TABLE} SET ${C.envelope} = rewritten.envelope
       FROM rewritten WHERE ${OUTBOX_TABLE}.${C.commandId} = rewritten.id`,
      piece.flatMap((command) => [command.commandId, envelopeOf(command)]),
    );
  }
};

export const removeFromOutbox = (db: LocalDb, commandIds: readonly string[]): void => {
  for (const piece of chunked(commandIds)) {
    db.run(`DELETE FROM ${OUTBOX_TABLE} WHERE ${C.commandId} IN (${sqlList(piece)})`, piece);
  }
};

/** Marks a command a rule refused: out of the send order, kept on the phone. */
export const markOutboxRefused = (db: LocalDb, commandId: string, reason: string): void => {
  db.run(`UPDATE ${OUTBOX_TABLE} SET ${C.refusalReason} = ? WHERE ${C.commandId} = ?`, [
    reason,
    commandId,
  ]);
};

/** Sendable entries and refused ones (one statement). */
export const countOutbox = (db: LocalDb): OutboxCounts => {
  const rows = db.all(
    `SELECT ${REFUSED_SQL} AS refused, COUNT(*) AS n FROM ${OUTBOX_TABLE} GROUP BY refused`,
  );
  const count = (refused: number): number =>
    Number(rows.find((row) => Number(row.refused) === refused)?.n ?? 0);
  return { pending: count(0), refused: count(1) };
};

/** Sendable entries; refused ones never count. */
export const countPending = (db: LocalDb): number => countOutbox(db).pending;

type DecodedEntries =
  | { readonly ok: true; readonly commands: readonly SentCommand[] }
  | { readonly ok: false; readonly detail: string };

/**
 * The commands the entries hold, each checked against the row it is stored in: a column that is
 * not what its row schema says, an envelope that is not a sent command, or one whose fields are
 * not the ones its row repeats, is local corruption, which reading again never cures.
 */
export const decodeEntries = (entries: readonly OutboxEntry[]): DecodedEntries => {
  const commands: SentCommand[] = [];
  for (const stored of entries) {
    const row = outboxSentSchema.safeParse(stored);
    if (!row.success) {
      return { ok: false, detail: `${String(stored.commandId)}: a stored column is not readable` };
    }
    const entry = row.data;
    let parsed: unknown;
    try {
      parsed = JSON.parse(entry.envelope);
    } catch {
      return { ok: false, detail: `${entry.commandId}: the stored envelope is not JSON` };
    }
    const decoded = sentCommandSchema.safeParse(parsed);
    if (!decoded.success) {
      return { ok: false, detail: `${entry.commandId}: the stored envelope is not a sent command` };
    }
    const command = decoded.data;
    if (OUTBOX_REPEATED_FIELDS.some((field) => command[field] !== entry[field])) {
      return { ok: false, detail: `${entry.commandId}: the stored envelope is another command` };
    }
    commands.push(decoded.data);
  }
  return { ok: true, commands };
};
