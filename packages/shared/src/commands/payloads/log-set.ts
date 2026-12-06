import { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { setLogValuesShape, setRefShape } from './fields';
import { lostSetSchema } from './lost-set';

/**
 * LogSet ("✓"): marks a pending set done with its values; startedAt is kept as it is.
 * `restore` (the set as this phone had it) brings the set back if another device removed it.
 */
export const logSetPayloadSchema = z.strictObject({
  ...setRefShape,
  ...setLogValuesShape,
  doneAt: timestampSchema,
  restore: z.exactOptional(lostSetSchema),
});
export type LogSetPayload = z.infer<typeof logSetPayloadSchema>;
