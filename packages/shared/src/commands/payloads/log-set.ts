import { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { setLogValuesShape, setRefShape } from './fields';

/** LogSet ("✓"): marks a pending set done with its values; startedAt is kept as it is. */
export const logSetPayloadSchema = z.strictObject({
  ...setRefShape,
  ...setLogValuesShape,
  doneAt: timestampSchema,
});
export type LogSetPayload = z.infer<typeof logSetPayloadSchema>;
