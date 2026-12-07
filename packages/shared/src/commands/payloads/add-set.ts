import { z } from 'zod';

import { setPlanShape, setRefShape } from './fields';

/** AddSet ("+ set"): a new pending row with its plan; values arrive with LogSet. */
export const addSetPayloadSchema = z.strictObject({ ...setRefShape, ...setPlanShape });
export type AddSetPayload = z.infer<typeof addSetPayloadSchema>;
