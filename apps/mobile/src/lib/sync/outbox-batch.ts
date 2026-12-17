import type { LocalDb } from '../db/local-db';
import { type OutboxEntry, readOutboxBatch } from '../db/outbox';
import { type TransportResult, TRANSPORT_FAILURE } from './apply-commands-transport';
import { OUTBOX_BATCH_BODY_BYTES, OUTBOX_BATCH_SIZE } from './constants';

// How much of the outbox one request carries (decisions/offline.md): at most `limit` commands
// and at most OUTBOX_BATCH_BODY_BYTES of body; an envelope larger than that goes alone. A batch
// the server or the network could not take (413, 5xx, no answer, a request timeout) makes the
// next try half of what was sent, down to one command, so one batch never stalls the queue;
// each delivered batch doubles the limit back up to OUTBOX_BATCH_SIZE.

/** The `{"commands":[...]}` around the envelopes, with room to spare. */
const BODY_WRAPPER_BYTES = 1_024;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_SERVER_ERROR = 500;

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
    bytes += utf8Length(entry.envelope) + 1;
    if (bytes > OUTBOX_BATCH_BODY_BYTES && batch.length > 0) break;
    batch.push(entry);
  }
  return batch;
};

/**
 * The limit after a send of `sent` commands: half of them after a failure a smaller batch may
 * cure, doubled back up after a delivered batch.
 */
export const nextLimit = (limit: number, sent: number, response: TransportResult): number => {
  if (response.ok) return Math.min(OUTBOX_BATCH_SIZE, limit * 2);
  const status = response.status ?? 0;
  const tooBig =
    response.failure === TRANSPORT_FAILURE.Network ||
    status === HTTP_PAYLOAD_TOO_LARGE ||
    status >= HTTP_SERVER_ERROR;
  return tooBig ? Math.max(1, Math.floor(Math.min(limit, sent) / 2)) : limit;
};
