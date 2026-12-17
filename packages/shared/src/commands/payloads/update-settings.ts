import { userSettingsSchema } from '../../model/user';
import { patchPayload } from './fields';

/** UpdateSettings: changes the given settings only; the inverse carries the previous values. */
export const updateSettingsPayloadSchema = patchPayload(
  {},
  userSettingsSchema.omit({ userId: true }).shape,
);
