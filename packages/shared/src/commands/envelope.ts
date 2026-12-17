import { z } from 'zod';

import { uuidSchema } from '../model/row-fields';
import { COMMAND_KINDS } from './vocabulary';

// The common envelope of every command (plan §5). Entity ids are created on the client,
// so a command applies identically on the phone and on the server.

export const COMMAND_SOURCE = { Ui: 'ui', Notification: 'notification' } as const;
export type CommandSource = (typeof COMMAND_SOURCE)[keyof typeof COMMAND_SOURCE];

export const commandKindSchema = z.enum(COMMAND_KINDS);

export const commandEnvelopeSchema = z.object({
  commandId: uuidSchema,
  kind: commandKindSchema,
  clientTs: z.iso.datetime(),
  deviceId: uuidSchema,
  source: z.enum(COMMAND_SOURCE),
  // Narrowed per kind by the discriminated union that S2 builds from the payload schemas.
  payload: z.record(z.string(), z.unknown()),
});
export type CommandEnvelope = z.infer<typeof commandEnvelopeSchema>;
