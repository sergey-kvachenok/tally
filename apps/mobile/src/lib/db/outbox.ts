import type { Command } from '@tally/shared/commands';

import type { LocalDb, SqlRow, SqlValue } from './local-db';
import { OUTBOX_COLUMN as C, OUTBOX_SEND_ORDER, OUTBOX_TABLE } from './schema/local';
import { chunked, sqlList } from './sql-list';

// The command outbox: unconfirmed commands in send order (OUTBOX_SEND_ORDER). A command a rule
// refused is marked refused: it keeps its reason, leaves the send order and stays on the phone
// until the user decides about it; nothing removes it on a server answer alone.

/** The one spelling of "this outbox row is refused" (a rule refused it) and its opposite. */
export const REFUSED_SQL = `${C.refusalReason} IS NOT NULL`;
const SENDABLE_SQL = `${C.refusalReason} IS NULL`;

/** The outbox fields a send reads: the query and the entry are built from this selection. */
const SENT_FIELDS = [
  'commandId',
  'kind',
  'envelope',
] as const satisfies readonly (keyof typeof C)[];

export type OutboxEntry = Readonly<Record<(typeof SENT_FIELDS)[number], string>>;

const entryOf = (row: SqlRow): OutboxEntry =>
  Object.fromEntries(SENT_FIELDS.map((field) => [field, String(row[C[field]])])) as OutboxEntry;

/** Sendable commands and the refused ones, from one statement. */
type OutboxCounts = { readonly pending: number; readonly refused: number };

/** What one queued command writes, per column: the insert takes its columns and values from it. */
const queuedRowOf = (command: Command): Readonly<Record<string, SqlValue>> => ({
  [C.commandId]: command.commandId,
  [C.kind]: command.kind,
  [C.clientTs]: command.clientTs,
  [C.envelope]: JSON.stringify(command),
});

export const enqueueCommand = (db: LocalDb, command: Command): void => {
  const row = queuedRowOf(command);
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
