import { z } from 'zod';

import { COMMAND_RESULT } from '../model/event-constants';
import { rowChangeWireSchema } from './apply/row-change';
import { commandEnvelopeSchema } from './envelope';

export { COMMAND_RESULT };
export { SERVER_REFUSAL } from './refusal';

// The wire contract of apply_commands (PostgREST RPC, decisions/offline.md, "Server
// dispatcher"): the command as the phone sends it and the answer the server gives. The server's
// map of these keys and its answer builder are generated from here (supabase/schema), so a key
// has one owner on both sides. The server records `kind` and `source` as sent: an unknown value
// of either is audit data, never refused there.

/** A command as it is sent: the envelope and the row changes its shared applier wrote. */
export const sentCommandSchema = commandEnvelopeSchema.extend({
  changes: z.array(rowChangeWireSchema),
});
export type SentCommand = z.infer<typeof sentCommandSchema>;

/**
 * The server's answer for one command it reached. `index` is the command's position in the sent
 * batch; `commandId` is the text the request carried, null when the server did not read it.
 */
export const commandOutcomeSchema = z.object({
  index: z.int().min(0),
  commandId: z.string().nullable(),
  result: z.enum(COMMAND_RESULT),
  refusalReason: z.string().nullish(),
  duplicate: z.boolean().nullish(),
});
export type CommandOutcome = z.infer<typeof commandOutcomeSchema>;

/** The answer of one call: the outcomes in the order the server reached the commands. */
export const applyCommandsAnswerSchema = z.object({ results: z.array(commandOutcomeSchema) });
