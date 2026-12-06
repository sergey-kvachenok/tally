import { z } from 'zod';

import { ownedRowSchema, bodyWeightKgSchema, timestampSchema } from './row-fields';

/** Row of `body_weight_entries` (0008): the only place body weight is stored. */
export const bodyWeightEntrySchema = ownedRowSchema.extend({
  measuredAt: timestampSchema,
  weightKg: bodyWeightKgSchema,
});
export type BodyWeightEntry = z.infer<typeof bodyWeightEntrySchema>;
