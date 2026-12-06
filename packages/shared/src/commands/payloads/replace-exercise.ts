import { z } from 'zod';

import { workoutExerciseSchema } from '../../model/workout';
import { cardContentSchema } from './card-content';

/**
 * ReplaceExercise: a new card (its own id) takes the place of the old one. Running workout:
 * the old card goes with its sets and note, the new one brings its own. Finished workout: the
 * old card's sets and note move to the new card, which brings none. The inverse puts the old
 * card back the same way, so a set logged on the old card elsewhere can still find it gone and
 * bring it back (decisions/commands.md).
 */
export const replaceExercisePayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
  card: cardContentSchema,
});
export type ReplaceExercisePayload = z.infer<typeof replaceExercisePayloadSchema>;
