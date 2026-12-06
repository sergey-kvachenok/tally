import { z } from 'zod';

import { COMMAND_PRIORITY, COMMAND_SOURCE } from '../commands/envelope';
import { COMMAND_RESULT } from './event-constants';
import { timestampSchema, uuidSchema } from './row-fields';

/** Row of `command_log` (0009): idempotency key and audit; payload is never read as state. */
export const commandLogSchema = z.object({
  commandId: uuidSchema,
  userId: uuidSchema,
  deviceId: uuidSchema,
  kind: z.string().min(1),
  source: z.enum(COMMAND_SOURCE),
  priority: z.enum(COMMAND_PRIORITY),
  clientTs: timestampSchema,
  appliedAt: timestampSchema,
  result: z.enum(COMMAND_RESULT),
  refusalReason: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
});
export type CommandLog = z.infer<typeof commandLogSchema>;
