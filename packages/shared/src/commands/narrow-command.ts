import { type Command, knownCommandSchema } from './command';
import type { CommandEnvelope } from './envelope';
import { isImplementedKind } from './payloads';
import { REFUSAL_REASON, type RefusalReason } from './refusal';

export type NarrowResult =
  | { readonly ok: true; readonly command: Command }
  | { readonly ok: false; readonly refusal: RefusalReason };

/**
 * A vocabulary envelope as a typed command: a kind no slice implemented yet is refused with
 * kind_not_implemented, a malformed one with invalid_payload. Never throws.
 */
export const narrowCommand = (command: Command | CommandEnvelope): NarrowResult => {
  if (!isImplementedKind(command.kind)) {
    return { ok: false, refusal: REFUSAL_REASON.KindNotImplemented };
  }
  const parsed = knownCommandSchema.safeParse(command);
  return parsed.success
    ? { ok: true, command: parsed.data }
    : { ok: false, refusal: REFUSAL_REASON.InvalidPayload };
};
