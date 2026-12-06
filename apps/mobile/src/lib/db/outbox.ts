import { type Command, COMMAND_PRIORITY } from '@tally/shared/commands';

import type { LocalDb } from './local-db';

// The command outbox: unconfirmed commands in send order (normal priority first, then
// clientTs). Refused rows stay with their reason and leave the send order for good.

export type OutboxEntry = {
  readonly commandId: string;
  readonly envelope: string;
  readonly attempts: number;
};

export type PendingCounts = { readonly normal: number; readonly low: number };

export const enqueueCommand = (db: LocalDb, command: Command): void => {
  db.run(
    `INSERT INTO outbox (command_id, kind, priority, client_ts, envelope)
     VALUES (?, ?, ?, ?, ?) ON CONFLICT (command_id) DO NOTHING`,
    [command.commandId, command.kind, command.priority, command.clientTs, JSON.stringify(command)],
  );
};

/** The next `size` sendable entries in send order. */
export const readOutboxBatch = (db: LocalDb, size: number): readonly OutboxEntry[] =>
  db
    .all(
      `SELECT command_id, envelope, attempts FROM outbox WHERE refusal_reason IS NULL
       ORDER BY CASE priority WHEN ? THEN 0 ELSE 1 END, client_ts, command_id LIMIT ?`,
      [COMMAND_PRIORITY.Normal, size],
    )
    .map((row) => ({
      commandId: String(row.command_id),
      envelope: String(row.envelope),
      attempts: Number(row.attempts),
    }));

const placeholders = (ids: readonly string[]): string => ids.map(() => '?').join(', ');

export const removeFromOutbox = (db: LocalDb, commandIds: readonly string[]): void => {
  if (commandIds.length === 0) return;
  db.run(`DELETE FROM outbox WHERE command_id IN (${placeholders(commandIds)})`, commandIds);
};

export const markOutboxRefused = (db: LocalDb, commandId: string, reason: string): void => {
  db.run('UPDATE outbox SET refusal_reason = ? WHERE command_id = ?', [reason, commandId]);
};

export const bumpOutboxAttempts = (db: LocalDb, commandIds: readonly string[]): void => {
  if (commandIds.length === 0) return;
  db.run(
    `UPDATE outbox SET attempts = attempts + 1 WHERE command_id IN (${placeholders(commandIds)})`,
    commandIds,
  );
};

/** Sendable entries per priority; refused ones never count. */
export const countPending = (db: LocalDb): PendingCounts => {
  const rows = db.all(
    'SELECT priority, COUNT(*) AS n FROM outbox WHERE refusal_reason IS NULL GROUP BY priority',
  );
  const countOf = (priority: string): number =>
    Number(rows.find((row) => row.priority === priority)?.n ?? 0);
  return { normal: countOf(COMMAND_PRIORITY.Normal), low: countOf(COMMAND_PRIORITY.Low) };
};
