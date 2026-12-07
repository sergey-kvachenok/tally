import { type Command, COMMAND_PRIORITY } from '@tally/shared/commands';

import type { LocalDb, SqlRow } from './local-db';
import { chunked, sqlList } from './sql-list';
import { parseTouched, touchedKey, type TouchedRow } from './touched-rows';

// The command outbox: unconfirmed commands in send order (normal priority first, then
// clientTs). A command a rule refused is quarantined: it keeps its reason, leaves the send
// order and keeps holding the rows it wrote until the user retries or discards it
// (outbox-quarantine.ts); nothing removes it on a server answer alone.

/** The one spelling of "this outbox row is quarantined" (a rule refused it) and its opposite. */
export const QUARANTINED_SQL = 'refusal_reason IS NOT NULL';
export const SENDABLE_SQL = 'refusal_reason IS NULL';

export type OutboxEntry = {
  readonly commandId: string;
  readonly kind: string;
  readonly priority: string;
  readonly envelope: string;
  /** Sends so far (each request that carried it, answered or not). */
  readonly attempts: number;
};

export type PendingCounts = { readonly normal: number; readonly low: number };

/** Sendable commands per priority and the quarantined ones, from one statement. */
export type OutboxCounts = PendingCounts & { readonly quarantined: number };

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
      `SELECT command_id, kind, priority, envelope, attempts FROM outbox
       WHERE ${SENDABLE_SQL}
       ORDER BY CASE priority WHEN ? THEN 0 ELSE 1 END, client_ts, command_id LIMIT ?`,
      [COMMAND_PRIORITY.Normal, size],
    )
    .map((row) => ({
      commandId: String(row.command_id),
      kind: String(row.kind),
      priority: String(row.priority),
      envelope: String(row.envelope),
      attempts: Number(row.attempts),
    }));

export const removeFromOutbox = (db: LocalDb, commandIds: readonly string[]): void => {
  for (const piece of chunked(commandIds)) {
    db.run(`DELETE FROM outbox WHERE command_id IN (${sqlList(piece)})`, piece);
  }
};

/** Quarantines a command a rule refused: out of the send order, its rows still held. */
export const markOutboxRefused = (db: LocalDb, commandId: string, reason: string): void => {
  db.run('UPDATE outbox SET refusal_reason = ? WHERE command_id = ?', [reason, commandId]);
};

export const bumpOutboxAttempts = (db: LocalDb, commandIds: readonly string[]): void => {
  if (commandIds.length === 0) return;
  db.run(
    `UPDATE outbox SET attempts = attempts + 1 WHERE command_id IN (${sqlList(commandIds)})`,
    commandIds,
  );
};

/** Sendable entries per priority and quarantined ones (one statement). */
export const countOutbox = (db: LocalDb): OutboxCounts => {
  const rows = db.all(
    `SELECT priority, ${QUARANTINED_SQL} AS quarantined, COUNT(*) AS n FROM outbox
     GROUP BY priority, quarantined`,
  );
  const sum = (match: (row: SqlRow) => boolean): number =>
    rows.filter(match).reduce((total, row) => total + Number(row.n), 0);
  const sendable = (priority: string) => (row: SqlRow) =>
    row.priority === priority && Number(row.quarantined) === 0;
  return {
    normal: sum(sendable(COMMAND_PRIORITY.Normal)),
    low: sum(sendable(COMMAND_PRIORITY.Low)),
    quarantined: sum((row) => Number(row.quarantined) === 1),
  };
};

/** Sendable entries per priority; quarantined ones never count. */
export const countPending = (db: LocalDb): PendingCounts => {
  const { normal, low } = countOutbox(db);
  return { normal, low };
};

/** Whose rows are held: every outbox command (default), the sendable or the quarantined. */
export const HELD_BY = {
  Outbox: 'outbox',
  Sendable: 'sendable',
  Quarantined: 'quarantined',
} as const;
export type HeldBy = (typeof HELD_BY)[keyof typeof HELD_BY];

const HELD_WHERE: Readonly<Record<HeldBy, string>> = {
  [HELD_BY.Outbox]: '',
  [HELD_BY.Sendable]: ` WHERE ${SENDABLE_SQL}`,
  [HELD_BY.Quarantined]: ` WHERE ${QUARANTINED_SQL}`,
};

/**
 * touchedKey of every row an outbox command wrote locally: a pending or a quarantined one
 * (no server copy overwrites them), or only those of the sendable or quarantined commands.
 */
export const readHeldTouched = (db: LocalDb, by: HeldBy = HELD_BY.Outbox): ReadonlySet<string> =>
  new Set(
    db
      .all(`SELECT touched FROM outbox${HELD_WHERE[by]}`)
      .flatMap((row) => (parseTouched(String(row.touched)) ?? []).map(touchedKey)),
  );

/**
 * Outbox rows whose touched column cannot be read are reset to [] (their rows are no longer
 * protected from pull nor put back by a discard); returns their ids so the caller reports
 * each once. Never breaks a pull or a discard.
 */
export const healCorruptTouched = (db: LocalDb): readonly string[] => {
  const corrupt = db
    .all('SELECT command_id, touched FROM outbox')
    .filter((row) => parseTouched(String(row.touched)) === null)
    .map((row) => String(row.command_id));
  for (const piece of chunked(corrupt)) {
    db.run(`UPDATE outbox SET touched = '[]' WHERE command_id IN (${sqlList(piece)})`, piece);
  }
  return corrupt;
};
