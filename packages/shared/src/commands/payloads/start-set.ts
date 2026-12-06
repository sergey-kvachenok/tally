import { z } from 'zod';

import { nullableTimestampSchema } from '../../model/row-fields';
import { setRefShape } from './fields';

/** StartSet ("Start set" on the rest bar or notification): writes sets.started_at. */
export const startSetPayloadSchema = z.strictObject({
  ...setRefShape,
  startedAt: nullableTimestampSchema,
});
export type StartSetPayload = z.infer<typeof startSetPayloadSchema>;
