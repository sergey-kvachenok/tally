import { z } from 'zod';

import { uuidSchema } from '../model/row-fields';
import { COMMAND_KINDS } from './vocabulary';

// The common envelope of every command (plan §5). Entity ids are created on the client,
// so a command applies identically on the phone and on the server.

export const COMMAND_SOURCE = { Ui: 'ui', Notification: 'notification', Voice: 'voice' } as const;
export type CommandSource = (typeof COMMAND_SOURCE)[keyof typeof COMMAND_SOURCE];

export const COMMAND_PRIORITY = { Normal: 'normal', Low: 'low' } as const;
export type CommandPriority = (typeof COMMAND_PRIORITY)[keyof typeof COMMAND_PRIORITY];

export const commandKindSchema = z.enum(COMMAND_KINDS);

export const commandEnvelopeSchema = z.object({
  commandId: uuidSchema,
  kind: commandKindSchema,
  clientTs: z.iso.datetime(),
  deviceId: uuidSchema,
  source: z.enum([COMMAND_SOURCE.Ui, COMMAND_SOURCE.Notification, COMMAND_SOURCE.Voice]),
  priority: z.enum([COMMAND_PRIORITY.Normal, COMMAND_PRIORITY.Low]),
  // Narrowed per kind by the discriminated union that S2 builds from the payload schemas.
  payload: z.record(z.string(), z.unknown()),
});
export type CommandEnvelope = z.infer<typeof commandEnvelopeSchema>;

export const REFUSAL_REASON = {
  CommandIdReused: 'command_id_reused',
  VoiceForbidden: 'voice_forbidden',
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
