import type { LocalDb } from '../local-db';
import { OUTBOX_COLUMN as C, OUTBOX_TABLE } from '../schema/local';

// Tests only: what waits in the outbox, in dispatch order, and which command is marked refused.

type QueuedCommand = readonly [commandId: string, refusalReason: string | null];

export const queuedCommands = (db: LocalDb): readonly QueuedCommand[] =>
  db
    .all(`SELECT ${C.commandId}, ${C.refusalReason} FROM ${OUTBOX_TABLE} ORDER BY ${C.seq}`)
    .map((row) => {
      const reason = row[C.refusalReason] ?? null;
      return [String(row[C.commandId]), reason === null ? null : String(reason)];
    });
