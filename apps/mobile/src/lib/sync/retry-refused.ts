import type { LocalDb } from '../db/local-db';
import {
  decodeRows,
  insertOutboxRows,
  queuedRowOf,
  readRefusedRows,
  removeFromOutbox,
} from '../db/outbox';
import { OUTBOX_COLUMN as C } from '../db/schema/local';

// «Повторить» (decisions/offline.md, "The user decides about a refusal"): the refused commands
// become waiting ones again, each at its own place in the send order and under a new command id, so
// the server decides it anew instead of answering from its log.

export type RetryResult =
  { readonly ok: true; readonly count: number } | { readonly ok: false; readonly detail: string };

/** All of them in one transaction; a refused command that cannot be read leaves everything as it is. */
export const retryRefused = (db: LocalDb, newId: () => string): RetryResult =>
  db.transaction(() => {
    const rows = readRefusedRows(db);
    const decoded = decodeRows(rows);
    if (!decoded.ok) return decoded;
    const { commands } = decoded;
    removeFromOutbox(
      db,
      commands.map((command) => command.commandId),
    );
    insertOutboxRows(
      db,
      commands.map((command, index) =>
        queuedRowOf({ ...command, commandId: newId() }, Number(rows[index]?.[C.seq])),
      ),
    );
    return { ok: true, count: commands.length };
  });
