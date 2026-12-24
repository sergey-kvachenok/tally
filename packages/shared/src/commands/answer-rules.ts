import { COMMAND_RESULT } from '../model/event-constants';
import { LOGGED_REFUSALS, SERVER_REFUSAL } from './refusal';
import {
  applyCommandsAnswerSchema,
  type CommandOutcome,
  type RefusedOutcome,
  type SentCommand,
  sentCommandSchema,
} from './wire';

// Which answers to a batch apply_commands can give (decisions/offline.md, "Server dispatcher"),
// stated once: the phone settles only an answer these rules accept, and the server's tests run
// the same rules over the SQL's real answers (supabase/tests/write-path.ts). They hold for a batch
// that meets the preconditions below, which the phone checks before it sends.
//
// - The commands the server applied come first, each at its own position and with its own id.
// - At most one outcome that is not applied follows, and nothing after it: at the next position
//   with that command's id; or, alone, the one command the server could not read (not an object,
//   or over the size cap), which it refuses invalid_payload, unlogged, before anything applies.
// - A duplicate refusal repeats a logged one, and only a refusal of the data is logged.
// - Without a refusal, every command is answered.

/** Why a batch or an answer was not accepted. */
export const ANSWER_ISSUE = {
  EmptyBatch: 'an empty batch',
  UndecodableCommand: 'a command that is not a sent command',
  RepeatedCommandId: 'a command id twice in one batch',
  OutOfOrder: 'commands out of clientTs order',
  Unreadable: 'an answer that is not the answer schema',
  Empty: 'no outcome for a non-empty batch',
  AppliedOutOfPlace: 'an applied outcome out of its position or with another id',
  AfterRefusal: 'an outcome after a refusal',
  Unanswered: 'commands left unanswered without a refusal',
  RefusalOutOfPlace: 'a refusal out of its position or with another id',
  UnreadEarly: 'a refusal without an id that is not the single early invalid_payload',
  DuplicateNotLogged: 'a duplicate of a refusal the log never keeps',
} as const;
type AnswerIssue = (typeof ANSWER_ISSUE)[keyof typeof ANSWER_ISSUE];

type BatchCheck =
  | { readonly ok: true; readonly commands: readonly SentCommand[] }
  | { readonly ok: false; readonly issue: AnswerIssue };

/**
 * The phone's preconditions on a batch: non-empty; every command a sent command (so its
 * `clientTs` has the stored form, whose text sorts like the instant); no id twice; in `clientTs`
 * order, as the server applies it.
 */
export const checkBatchPreconditions = (batch: readonly unknown[]): BatchCheck => {
  if (batch.length === 0) return { ok: false, issue: ANSWER_ISSUE.EmptyBatch };
  const commands: SentCommand[] = [];
  for (const item of batch) {
    const parsed = sentCommandSchema.safeParse(item);
    if (!parsed.success) return { ok: false, issue: ANSWER_ISSUE.UndecodableCommand };
    commands.push(parsed.data);
  }
  if (new Set(commands.map((command) => command.commandId)).size !== commands.length) {
    return { ok: false, issue: ANSWER_ISSUE.RepeatedCommandId };
  }
  const sorted = commands.every(
    (command, index) => index === 0 || (commands[index - 1]?.clientTs ?? '') <= command.clientTs,
  );
  return sorted ? { ok: true, commands } : { ok: false, issue: ANSWER_ISSUE.OutOfOrder };
};

type AnswerVerdict =
  | {
      readonly ok: true;
      /** How many commands, from the first, the server applied. */
      readonly applied: number;
      /** The outcome that stopped the batch, if one did. */
      readonly terminal: RefusedOutcome | null;
    }
  | { readonly ok: false; readonly issue: AnswerIssue };

const isRefused = (outcome: CommandOutcome): outcome is RefusedOutcome =>
  outcome.result === COMMAND_RESULT.Refused;

/** The terminal refusal checked against the batch, after `applied` applied commands. */
const terminalIssue = (
  sentIds: readonly string[],
  applied: number,
  terminal: RefusedOutcome,
): AnswerIssue | null => {
  if (terminal.commandId === null) {
    const early =
      applied === 0 &&
      terminal.index < sentIds.length &&
      terminal.refusalReason === SERVER_REFUSAL.InvalidPayload &&
      !terminal.duplicate;
    return early ? null : ANSWER_ISSUE.UnreadEarly;
  }
  if (terminal.index !== applied || terminal.commandId !== sentIds[applied]) {
    return ANSWER_ISSUE.RefusalOutOfPlace;
  }
  return terminal.duplicate && !LOGGED_REFUSALS.includes(terminal.refusalReason)
    ? ANSWER_ISSUE.DuplicateNotLogged
    : null;
};

/** Whether `answer` is an answer the server can give to the batch of `sentIds`, and what it says. */
export const validateAnswer = (sentIds: readonly string[], answer: unknown): AnswerVerdict => {
  const parsed = applyCommandsAnswerSchema.safeParse(answer);
  if (!parsed.success) return { ok: false, issue: ANSWER_ISSUE.Unreadable };
  const { results } = parsed.data;
  if (sentIds.length > 0 && results.length === 0) return { ok: false, issue: ANSWER_ISSUE.Empty };
  let applied = 0;
  for (const outcome of results) {
    if (isRefused(outcome)) break;
    if (outcome.index !== applied || outcome.commandId !== sentIds[applied]) {
      return { ok: false, issue: ANSWER_ISSUE.AppliedOutOfPlace };
    }
    applied += 1;
  }
  const rest = results.slice(applied);
  if (rest.length > 1) return { ok: false, issue: ANSWER_ISSUE.AfterRefusal };
  const [terminal] = rest;
  if (terminal === undefined || !isRefused(terminal)) {
    return applied === sentIds.length
      ? { ok: true, applied, terminal: null }
      : { ok: false, issue: ANSWER_ISSUE.Unanswered };
  }
  const issue = terminalIssue(sentIds, applied, terminal);
  return issue === null ? { ok: true, applied, terminal } : { ok: false, issue };
};
