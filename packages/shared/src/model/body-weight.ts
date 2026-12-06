import { z } from 'zod';

import { ownedRowSchema, positiveWeightKgSchema, timestampSchema } from './row-fields';

/** Row of `body_weight_entries` (0008): the only place body weight is stored. */
export const bodyWeightEntrySchema = ownedRowSchema.extend({
  measuredAt: timestampSchema,
  weightKg: positiveWeightKgSchema,
});
export type BodyWeightEntry = z.infer<typeof bodyWeightEntrySchema>;
