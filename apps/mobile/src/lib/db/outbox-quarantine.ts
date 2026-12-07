import type { LocalDb, SqlRow } from './local-db';
import { QUARANTINED_SQL } from './outbox';
import { chunked, sqlList, sqlTuples } from './sql-list';
import { parseTouched, type TouchedRow } from './touched-rows';

// The quarantine: outbox rows a rule refusal marked (refusal_reason set). They stay until the
// user decides: "Retry" clears the marks (they rejoin the send order by clientTs), "Discard"
// removes them after their rows were put back to the server's copies, and its "Undo" inserts
// the very same rows again. Generic: a reason code on the row, never a kind.

/** A quarantined command: its reason and the rows its local apply wrote. */
export type QuarantinedEntry = {
  readonly commandId: string;
  readonly clientTs: string;
  readonly reason: string;
  readonly touched: readonly TouchedRow[];
};

/** Every column of an outbox row, as stored (a discard's "Undo" puts it back unchanged). */
export type OutboxRow = SqlRow;

const OUTBOX_COLUMNS = [
  'command_id',
  'kind',
  'priority',
  'client_ts',
  'envelope',
  'attempts',
  'refusal_reason',
  'touched',
] as const;

/** Quarantined entries, oldest first. */
export const readQuarantined = (db: LocalDb): readonly QuarantinedEntry[] =>
  db
    .all(
      `SELECT command_id, client_ts, refusal_reason, touched FROM outbox
       WHERE ${QUARANTINED_SQL} ORDER BY client_ts, command_id`,
    )
    .map((row) => ({
      commandId: String(row.command_id),
      clientTs: String(row.client_ts),
      reason: String(row.refusal_reason),
      touched: parseTouched(String(row.touched)) ?? [],
    }));

/** "Retry": every quarantined command is sendable again, its attempts counted afresh. */
export const releaseQuarantine = (db: LocalDb): void => {
  db.run(`UPDATE outbox SET refusal_reason = NULL, attempts = 0 WHERE ${QUARANTINED_SQL}`);
};

/** The full outbox rows of these commands (for the "Undo" of a discard). */
export const readOutboxRows = (db: LocalDb, commandIds: readonly string[]): readonly OutboxRow[] =>
  chunked(commandIds).flatMap((piece) =>
    db.all(
      `SELECT ${OUTBOX_COLUMNS.join(', ')} FROM outbox WHERE command_id IN (${sqlList(piece)})`,
      piece,
    ),
  );

/** Puts outbox rows back exactly as read; a command id already queued is kept as it is. */
export const restoreOutboxRows = (db: LocalDb, rows: readonly OutboxRow[]): void => {
  // SQL_LIST_CHUNK rows of 8 columns stay far under SQLite's parameter limit.
  for (const piece of chunked(rows)) {
    db.run(
      `INSERT INTO outbox (${OUTBOX_COLUMNS.join(', ')})
       VALUES ${sqlTuples(piece.length, OUTBOX_COLUMNS.length)}
       ON CONFLICT (command_id) DO NOTHING`,
      piece.flatMap((row) => OUTBOX_COLUMNS.map((column) => row[column] ?? null)),
    );
  }
};
