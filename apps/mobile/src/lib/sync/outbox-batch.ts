import type { LocalDb } from '../db/local-db';
import { type OutboxEntry, readOutboxBatch } from '../db/outbox';
import { OUTBOX_BATCH_BODY_BYTES, OUTBOX_BATCH_SIZE } from './constants';
import { HTTP_STATUS } from './http-status';
import { CALL_FAILURE, type CallResult } from './server-call';

// How much of the outbox one request carries (decisions/offline.md, "Queue"): at most `limit`
// commands and at most OUTBOX_BATCH_BODY_BYTES of body; an envelope larger than that goes alone. A
// batch the server or the network could not take (413, 5xx, no answer, a request timeout) makes
// the next try half of what was attempted, down to one command, so one batch never stalls the
// queue; each delivered batch, one whose answer the shared answer rules accepted, doubles the limit
// back up to OUTBOX_BATCH_SIZE. Halving follows the attempted batch and its status, whatever
// outcome-class.ts makes of the failure.

/** The `{"commands":[...]}` around the envelopes, with room to spare. */
const BODY_WRAPPER_BYTES = 1_024;

const ONE_BYTE_BELOW = 0x80;
const TWO_BYTES_BELOW = 0x800;
const THREE_BYTES_BELOW = 0x10000;

/** Bytes of a string in UTF-8. */
export const utf8Length = (text: string): number => {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes +=
      code < ONE_BYTE_BELOW ? 1 : code < TWO_BYTES_BELOW ? 2 : code < THREE_BYTES_BELOW ? 3 : 4;
  }
  return bytes;
};

/** The next commands to send: the outbox's first ones, cut where the body would grow too big. */
export const nextBatch = (db: LocalDb, limit: number): readonly OutboxEntry[] => {
  const entries = readOutboxBatch(db, limit);
  let bytes = BODY_WRAPPER_BYTES;
  const batch: OutboxEntry[] = [];
  for (const entry of entries) {
    // Each envelope and the comma after it.
    bytes += utf8Length(String(entry.envelope)) + 1;
    if (bytes > OUTBOX_BATCH_BODY_BYTES && batch.length > 0) break;
    batch.push(entry);
  }
  return batch;
};

type FailedCall = Extract<CallResult, { ok: false }>;

/** Whether a failed send is one a smaller batch may cure: no answer, too large, a server error. */
const isTooBig = (call: FailedCall): boolean =>
  call.failure === CALL_FAILURE.Network ||
  (call.failure === CALL_FAILURE.Http &&
    (call.status === HTTP_STATUS.PayloadTooLarge || call.status >= HTTP_STATUS.ServerErrorMin));

/**
 * The limit after a failed send of `sent` commands: half of them when a smaller batch may cure
 * the failure, unchanged otherwise (nothing was attempted, or it is not the batch's size).
 */
export const limitAfterFailure = (limit: number, sent: number, call: FailedCall): number =>
  isTooBig(call) ? Math.max(1, Math.floor(Math.min(limit, sent) / 2)) : limit;

/** The limit after a delivered batch: doubled back up. */
export const limitAfterDelivery = (limit: number): number => Math.min(OUTBOX_BATCH_SIZE, limit * 2);
