import type { z } from 'zod';

import { userSettingsSchema } from '../../model/user';
import { patchPayload } from './fields';

/** UpdateSettings: changes the given settings only; the inverse carries the previous values. */
export const updateSettingsPayloadSchema = patchPayload(
  {},
  userSettingsSchema.omit({ userId: true }).shape,
);
export type UpdateSettingsPayload = z.infer<typeof updateSettingsPayloadSchema>;
