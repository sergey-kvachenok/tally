import { type Command, COMMAND_PRIORITY } from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { parseTouched, touchedKey, type TouchedRow } from './touched-rows';

// The command outbox: unconfirmed commands in send order (normal priority first, then
// clientTs). Refused rows keep their reason, leave the send order for good and are removed
// once the rows they touched are repaired from the server.

export type OutboxEntry = {
  readonly commandId: string;
  readonly envelope: string;
  readonly attempts: number;
};

export type PendingCounts = { readonly normal: number; readonly low: number };

/** A refused entry waiting for its repair: the reason and the rows its local apply wrote. */
export type RefusedEntry = {
  readonly commandId: string;
  readonly clientTs: string;
  readonly reason: string;
  readonly touched: readonly TouchedRow[];
};

export const enqueueCommand = (
  db: LocalDb,
  command: Command,
  touched: readonly TouchedRow[],
): void => {
  db.run(
    `INSERT INTO outbox (command_id, kind, priority, client_ts, envelope, touched)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (command_id) DO NOTHING`,
    [
      command.commandId,
      command.kind,
      command.priority,
      command.clientTs,
      JSON.stringify(command),
      JSON.stringify(touched),
    ],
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

/** Refused entries not repaired yet, oldest first. */
export const readRefusedEntries = (db: LocalDb): readonly RefusedEntry[] =>
  db
    .all(
      `SELECT command_id, client_ts, refusal_reason, touched FROM outbox
       WHERE refusal_reason IS NOT NULL ORDER BY client_ts, command_id`,
    )
    .map((row) => ({
      commandId: String(row.command_id),
      clientTs: String(row.client_ts),
      reason: String(row.refusal_reason),
      touched: parseTouched(String(row.touched)) ?? [],
    }));

/** touchedKey of every row a still-sendable command wrote locally. */
export const readPendingTouched = (db: LocalDb): ReadonlySet<string> =>
  new Set(
    db
      .all('SELECT touched FROM outbox WHERE refusal_reason IS NULL')
      .flatMap((row) => (parseTouched(String(row.touched)) ?? []).map(touchedKey)),
  );

/**
 * Outbox rows whose touched column cannot be read are reset to [] (their rows are no longer
 * protected from pull or repaired on refusal); returns their ids so the caller reports each
 * once. Never breaks a pull or a repair.
 */
export const healCorruptTouched = (db: LocalDb): readonly string[] => {
  const corrupt = db
    .all('SELECT command_id, touched FROM outbox')
    .filter((row) => parseTouched(String(row.touched)) === null)
    .map((row) => String(row.command_id));
  for (const id of corrupt) db.run("UPDATE outbox SET touched = '[]' WHERE command_id = ?", [id]);
  return corrupt;
};
