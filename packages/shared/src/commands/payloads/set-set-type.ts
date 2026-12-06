import { z } from 'zod';

import { setSchema } from '../../model/set';
import { setRefShape } from './fields';

/** SetSetType: the manual warm-up toggle sends typeSource manual; the inverse restores both. */
export const setSetTypePayloadSchema = z.strictObject({
  ...setRefShape,
  ...setSchema.pick({ setType: true, typeSource: true }).shape,
});
export type SetSetTypePayload = z.infer<typeof setSetTypePayloadSchema>;
