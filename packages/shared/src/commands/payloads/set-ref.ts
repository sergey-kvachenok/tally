import { z } from 'zod';

import { setRefShape } from './fields';

/** DeleteSet: the set reference is the whole payload; the inverse is a full-row RestoreSet. */
export const setRefPayloadSchema = z.strictObject(setRefShape);
export type SetRefPayload = z.infer<typeof setRefPayloadSchema>;
