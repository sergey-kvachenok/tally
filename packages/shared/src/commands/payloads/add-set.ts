import { z } from 'zod';

import { setSchema } from '../../model/set';
import { setRefShape } from './fields';

/** AddSet ("+ set"): a new pending row with its plan; values arrive with LogSet. */
export const addSetPayloadSchema = z.strictObject({
  ...setRefShape,
  ...setSchema.pick({
    setNo: true,
    roundNo: true,
    setType: true,
    typeSource: true,
    inputUnit: true,
    plannedWeightKg: true,
    plannedReps: true,
    plannedSeconds: true,
    plannedRestSec: true,
  }).shape,
});
export type AddSetPayload = z.infer<typeof addSetPayloadSchema>;
