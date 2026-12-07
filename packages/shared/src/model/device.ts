import { z } from 'zod';

import { DEVICE_PLATFORM } from './event-constants';
import { textSchema, timestampSchema, uuidSchema } from './row-fields';

/** Row of `devices` (0002): one per installed app instance; id = deviceId. */
export const deviceSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  platform: z.enum(DEVICE_PLATFORM),
  appVersion: textSchema.min(1),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  lastSeenAt: timestampSchema,
});
export type Device = z.infer<typeof deviceSchema>;
