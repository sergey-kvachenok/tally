import type { SentCommand } from '@tally/shared/commands';
import type { z } from 'zod';

import type { LocalDb, SqlRow, SqlValue } from './local-db';
import {
  OUTBOX_COLUMN as C,
  OUTBOX_SEND_ORDER,
  OUTBOX_TABLE,
  outboxRowSchema,
} from './schema/local';
import { chunked, sqlList } from './sql-list';
import { nextSyncMetaCount, SYNC_META_KEY } from './sync-meta';

// The command outbox: unconfirmed commands as they are sent (envelope and row changes), in send
// order (OUTBOX_SEND_ORDER: clientTs, then the dispatch sequence `seq`). A command a rule
// refused is marked refused: it keeps its reason, leaves the send order and stays on the phone
// until the user decides about it; nothing removes it on a server answer alone.

/** The one spelling of "this outbox row is refused" (a rule refused it) and its opposite. */
export const REFUSED_SQL = `${C.refusalReason} IS NOT NULL`;
const SENDABLE_SQL = `${C.refusalReason} IS NULL`;

/** What a send reads of an outbox row: the query, the entry type and its decoding share it. */
const sentEntrySchema = outboxRowSchema.pick({ commandId: true, kind: true, envelope: true });
const SENT_FIELDS = Object.keys(sentEntrySchema.shape) as readonly (keyof OutboxEntry)[];

export type OutboxEntry = z.infer<typeof sentEntrySchema>;

/** Decoded through the row schema: a value of the wrong type is refused, never stringified. */
const entryOf = (row: SqlRow): OutboxEntry =>
  sentEntrySchema.parse(Object.fromEntries(SENT_FIELDS.map((field) => [field, row[C[field]]])));

/** Sendable commands and the refused ones, from one statement. */
type OutboxCounts = { readonly pending: number; readonly refused: number };

/** What one queued command writes, per column: the insert takes its columns and values from it. */
const queuedRowOf = (command: SentCommand, seq: number): Readonly<Record<string, SqlValue>> => ({
  [C.commandId]: command.commandId,
  [C.kind]: command.kind,
  [C.clientTs]: command.clientTs,
  [C.seq]: seq,
  [C.envelope]: JSON.stringify(command),
});

/**
 * Queues a command as it is sent, with the next dispatch sequence number. Called inside the
 * dispatch transaction, so a rolled-back gesture takes its number back too.
 */
export const enqueueCommand = (db: LocalDb, command: SentCommand): void => {
  const row = queuedRowOf(command, nextSyncMetaCount(db, SYNC_META_KEY.OutboxSeq));
  const columns = Object.keys(row);
  db.run(
    `INSERT INTO ${OUTBOX_TABLE} (${columns.join(', ')})
     VALUES (${sqlList(columns)}) ON CONFLICT (${C.commandId}) DO NOTHING`,
    Object.values(row),
  );
};

/** The next `size` sendable entries in send order. */
export const readOutboxBatch = (db: LocalDb, size: number): readonly OutboxEntry[] =>
  db
    .all(
      `SELECT ${SENT_FIELDS.map((field) => C[field]).join(', ')} FROM ${OUTBOX_TABLE}
       WHERE ${SENDABLE_SQL}
       ORDER BY ${OUTBOX_SEND_ORDER} LIMIT ?`,
      [size],
    )
    .map(entryOf);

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
