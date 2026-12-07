// How much an envelope weighs (decisions/commands.md): the server stores an envelope up to
// MAX_ENVELOPE_BYTES (jsonb, pg_column_size; SQL cmd_max_envelope_bytes) and refuses a larger
// one. The phone measures UTF-8 JSON, which jsonb stores at about 1.15×, so it lets a command
// (and an "Undo") weigh at most ENVELOPE_BUDGET_BYTES: three quarters of the cap.

export const MAX_ENVELOPE_BYTES = 16_384;
export const ENVELOPE_BUDGET_BYTES = 12_288;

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

/** Bytes of an envelope as JSON. */
export const envelopeBytes = (envelope: unknown): number => utf8Length(JSON.stringify(envelope));

/** Whether an envelope stays within the phone's budget, so the server never refuses its size. */
export const fitsEnvelope = (envelope: unknown): boolean =>
  envelopeBytes(envelope) <= ENVELOPE_BUDGET_BYTES;
