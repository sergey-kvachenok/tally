import type { Command } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { markOutboxRefused, type OutboxEntry, removeFromOutbox } from '../db/outbox';
import type { SendCommands, TransportFailure, TransportResult } from './apply-commands-transport';
import { OUTBOX_BATCH_SIZE } from './constants';
import { nextBatch, nextLimit } from './outbox-batch';
import { classifyOutcome, OUTCOME_CLASS, refusalOf } from './outcome-class';

// Sends the outbox in batches (outbox-batch.ts: by count and body bytes, halved after a failed
// send) until it is empty or a send stops it. Each answer is classified in outcome-class.ts:
// confirmed commands leave the outbox, rule refusals are marked refused (kept, marked, rows
// untouched). The first command the server could not apply (or a request that failed) stops
// the flush: it and every later command of the batch stay queued in order, so nothing is sent
// past it until the next flush.

export const SENDER_FAILURE = {
  /** The server could not apply a command (apply_failed, no answer): it is sent again. */
  ServerError: 'server_error',
  Local: 'local',
} as const;

export type FlushResult =
  | { readonly ok: true; readonly confirmed: number; readonly refused: number }
  | {
      readonly ok: false;
      readonly failure: TransportFailure | (typeof SENDER_FAILURE)[keyof typeof SENDER_FAILURE];
      readonly detail: string;
    };

export type SenderDeps = {
  readonly db: LocalDb;
  readonly send: SendCommands;
  /** After every batch that changed the outbox (pending and refused counts). */
  readonly onOutboxChanged: () => void;
};

type Settled = { confirmed: number; refused: number; stop: OutboxEntry | null };

const settleBatch = (
  db: LocalDb,
  batch: readonly OutboxEntry[],
  response: TransportResult,
): Settled => {
  const settled: Settled = { confirmed: 0, refused: 0, stop: null };
  db.transaction(() => {
    for (const entry of batch) {
      const kind = classifyOutcome(response, entry.commandId);
      if (kind === OUTCOME_CLASS.Retry) {
        // This one and every later one stay queued as they are, in order.
        settled.stop = entry;
        break;
      }
      if (kind === OUTCOME_CLASS.Refused) {
        // A duplicate of a refused command is refused too: same reason, marked refused.
        markOutboxRefused(db, entry.commandId, refusalOf(response, entry.commandId));
        settled.refused += 1;
      } else {
        removeFromOutbox(db, [entry.commandId]);
        settled.confirmed += 1;
      }
    }
  });
  return settled;
};

const stopResult = (response: TransportResult, stop: OutboxEntry): FlushResult => {
  if (!response.ok) return response;
  const detail = `${stop.kind} ${stop.commandId}: ${refusalOf(response, stop.commandId)}`;
  return { ok: false, failure: SENDER_FAILURE.ServerError, detail };
};

/** Commands per request, shared by the flushes of one sender (outbox-batch.ts). */
type BatchLimit = { value: number };

const drain = async (deps: SenderDeps, limit: BatchLimit): Promise<FlushResult> => {
  let confirmed = 0;
  let refused = 0;
  for (;;) {
    const batch = nextBatch(deps.db, limit.value);
    if (batch.length === 0) return { ok: true, confirmed, refused };
    // The envelope was validated by parseCommand when dispatch stored it.
    const commands = batch.map((entry) => JSON.parse(entry.envelope) as Command);
    const response = await deps.send(commands);
    limit.value = nextLimit(limit.value, batch.length, response);
    const settled = settleBatch(deps.db, batch, response);
    confirmed += settled.confirmed;
    refused += settled.refused;
    if (response.ok) deps.onOutboxChanged();
    if (settled.stop !== null) return stopResult(response, settled.stop);
  }
};

export type OutboxSender = { readonly flush: () => Promise<FlushResult> };

/** One flush at a time: a flush requested while one runs joins it. Never rejects. */
export const createOutboxSender = (deps: SenderDeps): OutboxSender => {
  let running: Promise<FlushResult> | null = null;
  const limit: BatchLimit = { value: OUTBOX_BATCH_SIZE };
  const flush = (): Promise<FlushResult> => {
    running ??= drain(deps, limit)
      .catch((error: unknown) => ({
        ok: false as const,
        failure: SENDER_FAILURE.Local,
        detail: error instanceof Error ? error.message : String(error),
      }))
      .finally(() => {
        running = null;
      });
    return running;
  };
  return { flush };
};
