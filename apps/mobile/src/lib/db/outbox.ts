import { type SentCommand, sentCommandSchema } from '@tally/shared/commands';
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
// refused is marked refused: it keeps its reason and stays on the phone until the user decides
// about it; nothing removes it on a server answer alone, and while one is there nothing is sent
// (decisions/offline.md, "Queue": the queue waits behind it).

/** The one spelling of "this outbox row is refused" (a rule refused it). */
export const REFUSED_SQL = `${C.refusalReason} IS NOT NULL`;
/** Sendable: no refused row anywhere in the outbox. */
const SENDABLE_SQL = `NOT EXISTS (SELECT 1 FROM ${OUTBOX_TABLE} WHERE ${REFUSED_SQL})`;

/** What a send reads of an outbox row: the query, the entry type and its decoding share it. */
const sentEntrySchema = outboxRowSchema.pick({
  commandId: true,
  kind: true,
  clientTs: true,
  envelope: true,
});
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

/** The next `size` entries in send order; none while a refused command waits. */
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

/** The columns a row keeps of its command: its envelope must say the same. */
const ENTRY_KEY_FIELDS = [
  'commandId',
  'kind',
  'clientTs',
] as const satisfies readonly (keyof OutboxEntry & keyof SentCommand)[];

type DecodedEntries =
  | { readonly ok: true; readonly commands: readonly SentCommand[] }
  | { readonly ok: false; readonly detail: string };

/**
 * The commands the entries hold, each checked against the row it is stored in: an envelope that
 * is not a sent command, or whose id, kind or clientTs is not its row's, is local corruption.
 */
export const decodeEntries = (entries: readonly OutboxEntry[]): DecodedEntries => {
  const commands: SentCommand[] = [];
  for (const entry of entries) {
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
    if (ENTRY_KEY_FIELDS.some((field) => command[field] !== entry[field])) {
      return { ok: false, detail: `${entry.commandId}: the stored envelope is another command` };
    }
    commands.push(decoded.data);
  }
  return { ok: true, commands };
};
