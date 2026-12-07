import { isTelemetryKind, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';

import type { CommandOutcome, TransportResult } from './apply-commands-transport';

// The one place that decides what a send did to each command (decisions/offline.md). The
// phone never deletes what the user logged because of a server answer:
//
// | answer                                              | class      | the command               |
// | --------------------------------------------------- | ---------- | ------------------------- |
// | applied (a duplicate too)                           | Confirmed  | leaves the outbox         |
// | no answer: request failed (network, timeout, HTTP   | Retry      | stays in place; the queue |
// |   error, unreadable body) or this command unanswered |            | waits and retries, later  |
// | refused apply_failed or without a reason             |            | ones are not sent past it |
// | refused device_not_registered, first time            | Resend     | stays; the device         |
// |                                                       |            | registers, then resent    |
// | any other refusal (a rule)                           | Quarantine | stays, marked with the    |
// |                                                       |            | reason; rows untouched    |
// | any other refusal of a telemetry kind (vocabulary    | Drop       | leaves, reported: not the |
// |   flag `telemetry`, whatever its envelope priority)  |            | user's data, no rows      |

export const OUTCOME_CLASS = {
  Confirmed: 'confirmed',
  Retry: 'retry',
  Resend: 'resend',
  Quarantine: 'quarantine',
  Drop: 'drop',
} as const;
export type OutcomeClass = (typeof OUTCOME_CLASS)[keyof typeof OUTCOME_CLASS];

/** Refusal codes that report a server error, not a rule: the command is sent again. */
const SERVER_ERROR_REASONS: ReadonlySet<string> = new Set([REFUSAL_REASON.ApplyFailed]);

/**
 * The class of one sent command. `shouldResend` (device registration) is asked only about a
 * rule refusal and may count the question, so it is asked at most once per answer.
 */
export const classifyOutcome = (
  response: TransportResult,
  commandId: string,
  kind: string,
  shouldResend: (outcome: CommandOutcome) => boolean = () => false,
): OutcomeClass => {
  if (!response.ok) return OUTCOME_CLASS.Retry;
  const outcome = response.outcomes.find((o) => o.commandId === commandId);
  if (outcome === undefined) return OUTCOME_CLASS.Retry;
  if (outcome.result === COMMAND_RESULT.Applied) return OUTCOME_CLASS.Confirmed;
  const reason = outcome.refusalReason ?? null;
  if (reason === null || SERVER_ERROR_REASONS.has(reason)) return OUTCOME_CLASS.Retry;
  if (shouldResend(outcome)) return OUTCOME_CLASS.Resend;
  // By the kind's own vocabulary flag, never the envelope's priority (a caller may set it).
  return isTelemetryKind(kind) ? OUTCOME_CLASS.Drop : OUTCOME_CLASS.Quarantine;
};

/** The refusal reason of a command's answer (quarantine and drop record it). */
export const refusalOf = (response: TransportResult, commandId: string): string => {
  const outcome = response.ok
    ? response.outcomes.find((o) => o.commandId === commandId)
    : undefined;
  return outcome?.refusalReason ?? COMMAND_RESULT.Refused;
};
