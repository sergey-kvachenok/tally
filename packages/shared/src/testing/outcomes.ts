import { type CommandOutcome, COMMAND_RESULT } from '../commands/wire';

// The answers of apply_commands as the server gives them, for tests that need a valid one. A
// malformed answer is a literal of its test, never built here.

/** The outcome of a command the server applied (or, a duplicate, had applied). */
export const appliedOutcome = (
  index: number,
  commandId: string,
  duplicate = false,
): CommandOutcome => ({
  index,
  commandId,
  result: COMMAND_RESULT.Applied,
  refusalReason: null,
  duplicate,
});

/** The outcome of a command the server refused; a null id is one it could not read. */
export const refusedOutcome = (
  index: number,
  commandId: string | null,
  refusalReason: string,
  duplicate = false,
): CommandOutcome => ({
  index,
  commandId,
  result: COMMAND_RESULT.Refused,
  refusalReason,
  duplicate,
});

/** The whole answer to a batch the server applied in the order sent. */
export const appliedAnswer = (
  batch: readonly { readonly commandId: string }[],
  duplicate = false,
): { readonly results: readonly CommandOutcome[] } => ({
  results: batch.map(({ commandId }, index) => appliedOutcome(index, commandId, duplicate)),
});
