import { z } from 'zod';

import { COMMAND_RESULT } from '../model/event-constants';
import type { RowChange } from './apply/row-change';
import { rowChangeWireSchema } from './apply/row-change';
import type { Command } from './command';
import { commandEnvelopeSchema } from './envelope';

export { COMMAND_RESULT };
export { SERVER_REFUSAL } from './refusal';

// The wire contract of the client entry points (PostgREST RPCs, decisions/offline.md, "Server
// dispatcher"; decisions/account.md, "The phone registers itself"): the command as the phone sends
// it and the answers the server gives. The server's map of these keys and its answer builders are
// generated from here (supabase/schema), so a key has one owner on both sides. The server records
// `kind` and `source` as sent: an unknown value of either is audit data, never refused there.

/** A command as it is sent: the envelope and the row changes its shared applier wrote. */
export const sentCommandSchema = commandEnvelopeSchema.extend({
  changes: z.array(rowChangeWireSchema),
});
export type SentCommand = z.infer<typeof sentCommandSchema>;

/** The command as the phone stores and sends it: dispatch's command with its applier's changes. */
export const toSentCommand = (command: Command, changes: readonly RowChange[]): SentCommand => ({
  ...command,
  changes: [...changes],
});

/**
 * The keys of the server's answer for one command it reached, every one always present.
 * `index` is the command's position in the sent batch; `commandId` is the text the request
 * carried, null when the server could not read it. The SQL outcome builder renders these keys.
 */
const outcomeFields = {
  index: z.int().min(0),
  commandId: z.string().nullable(),
  result: z.enum(COMMAND_RESULT),
  refusalReason: z.string().nullable(),
  duplicate: z.boolean(),
};

/**
 * Which result carries a refusal reason, as the reason each allows: the variants below read an
 * outcome with it, and the SQL that tells the result by its reason is rendered from it.
 */
export const REASON_OF_RESULT = {
  [COMMAND_RESULT.Applied]: z.null(),
  [COMMAND_RESULT.Refused]: z.string().min(1),
} as const satisfies Record<z.infer<typeof outcomeFields.result>, z.ZodType>;

/** One outcome as the SQL builds it: every key, before the variants narrow them. */
export const commandOutcomeFieldsSchema = z.strictObject(outcomeFields);

/** An applied command (a duplicate too): its id as sent, no reason. */
const appliedOutcomeSchema = z.strictObject({
  ...outcomeFields,
  commandId: z.string(),
  result: z.literal(COMMAND_RESULT.Applied),
  refusalReason: REASON_OF_RESULT[COMMAND_RESULT.Applied],
});

/** A command not applied: always with its reason. */
const refusedOutcomeSchema = z.strictObject({
  ...outcomeFields,
  result: z.literal(COMMAND_RESULT.Refused),
  refusalReason: REASON_OF_RESULT[COMMAND_RESULT.Refused],
});

/** The outcome variants a reader accepts; which sequence of them is possible: answer-rules.ts. */
export const commandOutcomeSchema = z.discriminatedUnion('result', [
  appliedOutcomeSchema,
  refusedOutcomeSchema,
]);
export type CommandOutcome = z.infer<typeof commandOutcomeSchema>;
export type RefusedOutcome = z.infer<typeof refusedOutcomeSchema>;

/** The answer of one apply_commands call: the outcomes in the order the server reached them. */
export const applyCommandsAnswerSchema = z.strictObject({ results: z.array(commandOutcomeSchema) });
export type ApplyCommandsAnswer = z.infer<typeof applyCommandsAnswerSchema>;

/**
 * The answer of register_device: whether the calling phone is the account's open phone. Its one
 * key is rendered into the SQL answer (supabase/schema/command-answer.ts).
 */
export const registerDeviceAnswerSchema = z.strictObject({ open: z.boolean() });
export type RegisterDeviceAnswer = z.infer<typeof registerDeviceAnswerSchema>;

/**
 * The SQLSTATE register_device refuses its arguments with (no device, no first row or an invalid
 * one), which the same call would be refused with again. The server raises it through a function
 * rendered from here (supabase/schema/command-answer.ts); the phone holds the registration on it.
 */
export const REGISTRATION_REFUSED_SQLSTATE = '22023';
