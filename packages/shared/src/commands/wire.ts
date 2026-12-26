import { z } from 'zod';

import { COMMAND_RESULT } from '../model/event-constants';
import type { RowChange } from './apply/row-change';
import { rowChangeWireSchema } from './apply/row-change';
import type { Command } from './command';
import { commandEnvelopeSchema } from './envelope';

export { COMMAND_RESULT };
export { SERVER_REFUSAL } from './refusal';

// What the sync and the server say to each other (until step 3a): the command as the phone sends it
// and the answers the server gives.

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
 * carried, null when the server could not read it.
 */
const outcomeFields = {
  index: z.int().min(0),
  commandId: z.string().nullable(),
  result: z.enum(COMMAND_RESULT),
  refusalReason: z.string().nullable(),
  duplicate: z.boolean(),
};

/** An applied command (a duplicate too): its id as sent, no reason. */
const appliedOutcomeSchema = z.strictObject({
  ...outcomeFields,
  commandId: z.string(),
  result: z.literal(COMMAND_RESULT.Applied),
  refusalReason: z.null(),
});

/** A command not applied: always with its reason. */
const refusedOutcomeSchema = z.strictObject({
  ...outcomeFields,
  result: z.literal(COMMAND_RESULT.Refused),
  refusalReason: z.string().min(1),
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

/** The answer of register_device: whether the calling phone is the account's open phone. */
export const registerDeviceAnswerSchema = z.strictObject({ open: z.boolean() });
export type RegisterDeviceAnswer = z.infer<typeof registerDeviceAnswerSchema>;

/**
 * The SQLSTATE register_device refuses its arguments with (no device, no first row or an invalid
 * one), which the same call would be refused with again: the phone holds the registration on it.
 */
export const REGISTRATION_REFUSED_SQLSTATE = '22023';
