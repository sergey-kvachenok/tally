import { z } from 'zod';

import { setSchema } from '../../model/set';
import { setRefShape } from './fields';

/** SetRpe: RPE 1..10 in steps of 0.5; null clears it. */
export const setRpePayloadSchema = z.strictObject({ ...setRefShape, rpe: setSchema.shape.rpe });
export type SetRpePayload = z.infer<typeof setRpePayloadSchema>;
