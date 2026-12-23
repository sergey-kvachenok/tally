import { z } from 'zod';

import { uuidSchema } from './row-fields';

/**
 * What a row of the user about an exercise of the catalog begins with (decisions/data-model.md, "A
 * catalog exercise is referred to directly"). The table refuses a second one of the same exercise.
 */
export const catalogExerciseRowShape = {
  id: uuidSchema,
  userId: uuidSchema,
  /** The catalog exercise: its slug. */
  exerciseSlug: z.string(),
};
