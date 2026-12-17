import { z } from 'zod';

import { timestampSchema, uuidSchema } from '../model/row-fields';
import { COMMAND_KINDS } from './vocabulary';

// The schema of the envelope every command shares; what it carries and why:
// docs/knowledge-map/decisions/commands.md, "Envelope".

export const COMMAND_SOURCE = { Ui: 'ui' } as const;
export type CommandSource = (typeof COMMAND_SOURCE)[keyof typeof COMMAND_SOURCE];

const commandKindSchema = z.enum(COMMAND_KINDS);

export const commandEnvelopeSchema = z.object({
  commandId: uuidSchema,
  kind: commandKindSchema,
  clientTs: timestampSchema,
  deviceId: uuidSchema,
  source: z.enum(COMMAND_SOURCE),
  // Narrowed per kind by the discriminated union of command.ts, built from the payload schemas.
  payload: z.record(z.string(), z.unknown()),
});
