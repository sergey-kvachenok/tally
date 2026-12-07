import type { Command } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import {
  bumpOutboxAttempts,
  markOutboxRefused,
  type OutboxEntry,
  removeFromOutbox,
} from '../db/outbox';
import type { CommandOutcome, SendCommands, TransportFailure } from './apply-commands-transport';
import { OUTBOX_BATCH_SIZE } from './constants';
import { nextBatch, nextLimit } from './outbox-batch';

// Sends the outbox in batches (outbox-batch.ts: by count and body bytes, halved after a failed
// send) until it is empty or a send fails. Confirmed commands leave
// the outbox, refused ones are marked (never sent again; repairRefused reconciles and reports
// them), unless the caller asks to send one again (it stays queued, the flush stops with
// `resend`).

export const SENDER_FAILURE = {
  Incomplete: 'incomplete',
  Local: 'local',
  /** A refused command stays queued to be sent again (shouldResend). */
  Resend: 'resend',
  /** The device row could not be registered, so nothing was sent. */
  Unregistered: 'unregistered',
  /** Refused commands wait for their rows to be repaired from the server. */
  Repair: 'repair',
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
  /** After every batch that changed the outbox (pending counts). */
  readonly onOutboxChanged: () => void;
  /** A refusal the caller can cure (and then send again); the command stays queued. */
  readonly shouldResend?: (outcome: CommandOutcome) => boolean;
};

type Settled = {
  confirmed: number;
  refused: number;
  unanswered: number;
  resend: number;
};

const settleBatch = (
  { db, shouldResend }: SenderDeps,
  batch: readonly OutboxEntry[],
  outcomes: readonly CommandOutcome[],
): Settled => {
  const settled: Settled = { confirmed: 0, refused: 0, unanswered: 0, resend: 0 };
  db.transaction(() => {
    for (const entry of batch) {
      const outcome = outcomes.find((o) => o.commandId === entry.commandId);
      if (outcome === undefined) settled.unanswered += 1;
      else if (outcome.result === COMMAND_RESULT.Applied) {
        removeFromOutbox(db, [entry.commandId]);
        settled.confirmed += 1;
      } else if (shouldResend?.(outcome) === true) {
        settled.resend += 1;
      } else {
        // A duplicate of a refused command is refused too: same reason, never resent.
        markOutboxRefused(db, entry.commandId, outcome.refusalReason ?? COMMAND_RESULT.Refused);
        settled.refused += 1;
      }
    }
    bumpOutboxAttempts(
      db,
      batch.map((e) => e.commandId),
    );
  });
  return settled;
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
    limit.value = nextLimit(limit.value, response);
    if (!response.ok) {
      bumpOutboxAttempts(
        deps.db,
        batch.map((e) => e.commandId),
      );
      return response;
    }
    const settled = settleBatch(deps, batch, response.outcomes);
    confirmed += settled.confirmed;
    refused += settled.refused;
    deps.onOutboxChanged();
    if (settled.unanswered > 0) {
      const detail = `${String(settled.unanswered)} commands had no result`;
      return { ok: false, failure: SENDER_FAILURE.Incomplete, detail };
    }
    if (settled.resend > 0) {
      const detail = `${String(settled.resend)} commands wait to be sent again`;
      return { ok: false, failure: SENDER_FAILURE.Resend, detail };
    }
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
