// How much an envelope weighs (decisions/commands.md). The phone and the server measure the
// same thing: the UTF-8 bytes of the envelope as Postgres prints jsonb (`octet_length(c::text)`:
// ", " between members and items, ": " after keys), so whatever the phone accepts the server
// accepts by size. The server stores an envelope up to MAX_ENVELOPE_BYTES (SQL
// cmd_max_envelope_bytes); the phone lets a command or an "Undo" weigh at most
// ENVELOPE_BUDGET_BYTES: the cap less a fixed margin for an undo's own envelope (its source
// and priority may be longer than the command's: "notification", "normal").

export const MAX_ENVELOPE_BYTES = 65_536;
export const ENVELOPE_MARGIN_BYTES = 64;
export const ENVELOPE_BUDGET_BYTES = MAX_ENVELOPE_BYTES - ENVELOPE_MARGIN_BYTES;
/** Largest apply_commands request body (= the Edge Function's MAX_BODY_BYTES): outer ceiling. */
export const MAX_BATCH_BODY_BYTES = 1_000_000;
/**
 * Body the phone puts in one request: it cuts its outbox batches by summed envelope bytes to
 * this (one envelope of MAX_ENVELOPE_BYTES always fits), well under MAX_BATCH_BODY_BYTES.
 */
export const OUTBOX_BATCH_BODY_BYTES = 262_144;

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

/**
 * A JSON value as Postgres prints jsonb, up to the order of object keys (which never changes
 * the length). Numbers print as JSON.stringify prints them: the payload schemas allow no value
 * that JavaScript writes with an exponent.
 */
export const jsonbText = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const members = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([key, v]) => `${JSON.stringify(key)}: ${jsonbText(v)}`);
    return `{${members.join(', ')}}`;
  }
  return JSON.stringify(value);
};

/** Bytes of an envelope as the server measures it. */
export const envelopeBytes = (envelope: unknown): number => utf8Length(jsonbText(envelope));

/** Whether an envelope stays within the phone's budget, so the server never refuses its size. */
export const fitsEnvelope = (envelope: unknown): boolean =>
  envelopeBytes(envelope) <= ENVELOPE_BUDGET_BYTES;
