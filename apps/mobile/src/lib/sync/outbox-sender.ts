import { type Command, isTelemetryKind } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import {
  bumpOutboxAttempts,
  markOutboxRefused,
  type OutboxEntry,
  removeFromOutbox,
} from '../db/outbox';
import type {
  CommandOutcome,
  SendCommands,
  TransportFailure,
  TransportResult,
} from './apply-commands-transport';
import { OUTBOX_BATCH_SIZE } from './constants';
import { nextBatch, nextLimit } from './outbox-batch';
import { classifyOutcome, OUTCOME_CLASS, type OutcomeClass, refusalOf } from './outcome-class';

// Sends the outbox in batches (outbox-batch.ts: by count and body bytes, halved after a failed
// send) until it is empty or a send stops it. Each answer is classified in outcome-class.ts:
// confirmed commands leave the outbox, rule refusals are quarantined (kept, marked, rows
// untouched), refused telemetry is dropped. The first command the server could not apply
// (or a request that failed) stops the flush: it and every later command of the batch stay
// queued in order, so nothing is sent past it; the scheduler retries with backoff.

export const SENDER_FAILURE = {
  /** The server could not apply a command (apply_failed, no answer): it is sent again. */
  ServerError: 'server_error',
  Local: 'local',
  /** A refused command stays queued to be sent again (shouldResend). */
  Resend: 'resend',
  /** The device row could not be registered, so nothing was sent. */
  Unregistered: 'unregistered',
  /** Deferred server rows could not be fetched again (retry-deferred.ts). */
  Deferred: 'deferred',
  /** The stored user has no session: nothing is sent until it is restored. */
  NoSession: 'no_session',
} as const;

export type FlushResult =
  | { readonly ok: true; readonly confirmed: number; readonly quarantined: number }
  | {
      readonly ok: false;
      readonly failure: TransportFailure | (typeof SENDER_FAILURE)[keyof typeof SENDER_FAILURE];
      readonly detail: string;
      /** The command the queue now waits on, when this flush sent it and it failed. */
      readonly waiting?: WaitingCommand;
    };

export type WaitingCommand = {
  /** Its failed sends so far, this one included (outbox.attempts). */
  readonly attempts: number;
  /** A telemetry kind: nothing of the user's waits behind it. */
  readonly telemetry: boolean;
};

export type SenderDeps = {
  readonly db: LocalDb;
  readonly send: SendCommands;
  /** After every batch that changed the outbox (pending and quarantined counts). */
  readonly onOutboxChanged: () => void;
  /** A refusal the caller can cure (and then send again); the command stays queued. */
  readonly shouldResend?: (outcome: CommandOutcome) => boolean;
  /** A refused telemetry kind (vocabulary flag) left the outbox (report it). */
  readonly onDropped?: (entry: OutboxEntry, reason: string) => void;
};

type Stop = { readonly entry: OutboxEntry; readonly class: OutcomeClass };

type Settled = { confirmed: number; quarantined: number; stop: Stop | null };

const settleBatch = (
  { db, shouldResend, onDropped }: SenderDeps,
  batch: readonly OutboxEntry[],
  response: TransportResult,
): Settled => {
  const settled: Settled = { confirmed: 0, quarantined: 0, stop: null };
  const dropped: [OutboxEntry, string][] = [];
  db.transaction(() => {
    for (const entry of batch) {
      const kind = classifyOutcome(response, entry.commandId, entry.kind, shouldResend);
      if (kind === OUTCOME_CLASS.Retry || kind === OUTCOME_CLASS.Resend) {
        // This one and every later one stay queued as they are, in order.
        settled.stop = { entry, class: kind };
        break;
      }
      if (kind === OUTCOME_CLASS.Quarantine) {
        // A duplicate of a refused command is refused too: same reason, quarantined.
        markOutboxRefused(db, entry.commandId, refusalOf(response, entry.commandId));
        settled.quarantined += 1;
      } else {
        removeFromOutbox(db, [entry.commandId]);
        if (kind === OUTCOME_CLASS.Confirmed) settled.confirmed += 1;
        else dropped.push([entry, refusalOf(response, entry.commandId)]);
      }
    }
    // Only the command the queue now waits on has failed a send (its attempts count).
    bumpOutboxAttempts(db, settled.stop === null ? [] : [settled.stop.entry.commandId]);
  });
  for (const [entry, reason] of dropped) onDropped?.(entry, reason);
  return settled;
};

const stopResult = (response: TransportResult, stop: Stop): FlushResult => {
  const { commandId, kind } = stop.entry;
  const waiting = { attempts: stop.entry.attempts + 1, telemetry: isTelemetryKind(kind) };
  if (!response.ok) return { ...response, waiting };
  if (stop.class === OUTCOME_CLASS.Resend) {
    return { ok: false, failure: SENDER_FAILURE.Resend, detail: `${kind} ${commandId}`, waiting };
  }
  const why = refusalOf(response, commandId);
  const detail = `${kind} ${commandId}: ${why}`;
  return { ok: false, failure: SENDER_FAILURE.ServerError, detail, waiting };
};

/** Commands per request, shared by the flushes of one sender (outbox-batch.ts). */
type BatchLimit = { value: number };

const drain = async (deps: SenderDeps, limit: BatchLimit): Promise<FlushResult> => {
  let confirmed = 0;
  let quarantined = 0;
  for (;;) {
    const batch = nextBatch(deps.db, limit.value);
    if (batch.length === 0) return { ok: true, confirmed, quarantined };
    // The envelope was validated by parseCommand when dispatch stored it.
    const commands = batch.map((entry) => JSON.parse(entry.envelope) as Command);
    const response = await deps.send(commands);
    limit.value = nextLimit(limit.value, batch.length, response);
    const settled = settleBatch(deps, batch, response);
    confirmed += settled.confirmed;
    quarantined += settled.quarantined;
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
