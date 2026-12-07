import { z } from 'zod';

import { positionSchema, uuidSchema } from '../../model/row-fields';
import { cardSetSchema } from './card-sets';
import { workoutStartShape } from './fields';

/**
 * Where a set lived and what it was, carried by LogSet and EditSet: when another device has
 * removed the set (DeleteSet), its card (RemoveExercise) or replaced the card in a running
 * workout, the command brings the card and the set back instead of losing the work
 * (decisions/commands.md). `set.id` is the command's setId; `workout` is what its workout row
 * started with, so a LogSet brings back a workout another device discarded, finished.
 */
export const lostSetSchema = z.strictObject({
  workoutId: uuidSchema,
  workout: z.strictObject(workoutStartShape),
  exerciseId: uuidSchema,
  position: positionSchema,
  set: cardSetSchema,
});
export type LostSet = z.infer<typeof lostSetSchema>;
