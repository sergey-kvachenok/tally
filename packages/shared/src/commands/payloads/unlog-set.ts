import { z } from 'zod';

import { nullableTimestampSchema } from '../../model/row-fields';
import { SET_STATUS } from '../../model/workout-constants';
import { setLogValuesShape, setRefShape } from './fields';

/** The state a set returns to when its log is undone: never `done`. */
export const setUnloggedStateSchema = z.strictObject({
  status: z.enum([SET_STATUS.Pending, SET_STATUS.NotDone]),
  doneAt: nullableTimestampSchema,
  ...setLogValuesShape,
});

/** UnlogSet ("undo" after a set): restores the values the set had before LogSet. */
export const unlogSetPayloadSchema = z.strictObject({
  ...setRefShape,
  restore: setUnloggedStateSchema,
});
export type UnlogSetPayload = z.infer<typeof unlogSetPayloadSchema>;
