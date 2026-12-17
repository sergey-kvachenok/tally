import { REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';

import type { TransportResult } from './apply-commands-transport';

// The one place that decides what a send did to each command (decisions/offline.md). The
// phone never deletes what the user logged because of a server answer:
//
// | answer                                              | class      | the command               |
// | --------------------------------------------------- | ---------- | ------------------------- |
// | applied (a duplicate too)                           | Confirmed  | leaves the outbox         |
// | no answer: request failed (network, timeout, HTTP   | Retry      | stays in place; the queue |
// |   error, unreadable body) or this command unanswered |            | waits for the next send;  |
// | refused apply_failed or without a reason             |            | none is sent past it      |
// | any other refusal (a rule)                           | Refused    | stays, marked with the    |
// |                                                       |            | reason; rows untouched    |

export const OUTCOME_CLASS = {
  Confirmed: 'confirmed',
  Retry: 'retry',
  Refused: 'refused',
} as const;
export type OutcomeClass = (typeof OUTCOME_CLASS)[keyof typeof OUTCOME_CLASS];

/** Refusal codes that report a server error, not a rule: the command is sent again. */
const SERVER_ERROR_REASONS: ReadonlySet<string> = new Set([REFUSAL_REASON.ApplyFailed]);

/** The class of one sent command. */
export const classifyOutcome = (response: TransportResult, commandId: string): OutcomeClass => {
  if (!response.ok) return OUTCOME_CLASS.Retry;
  const outcome = response.outcomes.find((o) => o.commandId === commandId);
  if (outcome === undefined) return OUTCOME_CLASS.Retry;
  if (outcome.result === COMMAND_RESULT.Applied) return OUTCOME_CLASS.Confirmed;
  const reason = outcome.refusalReason ?? null;
  if (reason === null || SERVER_ERROR_REASONS.has(reason)) return OUTCOME_CLASS.Retry;
  return OUTCOME_CLASS.Refused;
};

/** The refusal reason of a command's answer (the refused command records it). */
export const refusalOf = (response: TransportResult, commandId: string): string => {
  const outcome = response.ok
    ? response.outcomes.find((o) => o.commandId === commandId)
    : undefined;
  return outcome?.refusalReason ?? COMMAND_RESULT.Refused;
};
