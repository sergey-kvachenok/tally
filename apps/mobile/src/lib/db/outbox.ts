import type { Command } from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { OUTBOX_SEND_ORDER } from './schema/local';
import { chunked, sqlList } from './sql-list';

// The command outbox: unconfirmed commands in send order (OUTBOX_SEND_ORDER). A command a rule
// refused is marked refused: it keeps its reason, leaves the send order and stays on the phone
// until the user decides about it; nothing removes it on a server answer alone.

/** The one spelling of "this outbox row is refused" (a rule refused it) and its opposite. */
export const REFUSED_SQL = 'refusal_reason IS NOT NULL';
export const SENDABLE_SQL = 'refusal_reason IS NULL';

export type OutboxEntry = {
  readonly commandId: string;
  readonly kind: string;
  readonly envelope: string;
};

/** Sendable commands and the refused ones, from one statement. */
export type OutboxCounts = { readonly pending: number; readonly refused: number };

export const enqueueCommand = (db: LocalDb, command: Command): void => {
  db.run(
    `INSERT INTO outbox (command_id, kind, client_ts, envelope)
     VALUES (?, ?, ?, ?) ON CONFLICT (command_id) DO NOTHING`,
    [command.commandId, command.kind, command.clientTs, JSON.stringify(command)],
  );
};

/** The next `size` sendable entries in send order. */
export const readOutboxBatch = (db: LocalDb, size: number): readonly OutboxEntry[] =>
  db
    .all(
      `SELECT command_id, kind, envelope FROM outbox
       WHERE ${SENDABLE_SQL}
       ORDER BY ${OUTBOX_SEND_ORDER} LIMIT ?`,
      [size],
    )
    .map((row) => ({
      commandId: String(row.command_id),
      kind: String(row.kind),
      envelope: String(row.envelope),
    }));

export const removeFromOutbox = (db: LocalDb, commandIds: readonly string[]): void => {
  for (const piece of chunked(commandIds)) {
    db.run(`DELETE FROM outbox WHERE command_id IN (${sqlList(piece)})`, piece);
  }
};

/** Marks a command a rule refused: out of the send order, kept on the phone. */
export const markOutboxRefused = (db: LocalDb, commandId: string, reason: string): void => {
  db.run('UPDATE outbox SET refusal_reason = ? WHERE command_id = ?', [reason, commandId]);
};

/** Sendable entries and refused ones (one statement). */
export const countOutbox = (db: LocalDb): OutboxCounts => {
  const rows = db.all(
    `SELECT ${REFUSED_SQL} AS refused, COUNT(*) AS n FROM outbox GROUP BY refused`,
  );
  const count = (refused: number): number =>
    Number(rows.find((row) => Number(row.refused) === refused)?.n ?? 0);
  return { pending: count(0), refused: count(1) };
};

/** Sendable entries; refused ones never count. */
export const countPending = (db: LocalDb): number => countOutbox(db).pending;
