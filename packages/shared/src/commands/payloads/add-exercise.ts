import { z } from 'zod';

import { workoutExerciseSchema } from '../../model/workout';
import { cardContentShape, skipFieldsConsistent } from './card-content';

// AddExercise: a card with its sets at `position` (clamped to the end; later cards move down
// by one). The same payload restores a removed card (the inverse of RemoveExercise): card
// fields, sets and the card note exactly as they were. supersetGroupId must be null until S4:
// no group exists before GroupSuperset, so a non-null id is refused (superset_group_not_found).

export const addExercisePayloadSchema = skipFieldsConsistent(
  z.strictObject({
    ...cardContentShape,
    ...workoutExerciseSchema.pick({
      workoutId: true,
      position: true,
      replacedFromExerciseId: true,
    }).shape,
  }),
);
export type AddExercisePayload = z.infer<typeof addExercisePayloadSchema>;
