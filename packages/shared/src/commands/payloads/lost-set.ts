import { z } from 'zod';

import { positionSchema, uuidSchema } from '../../model/row-fields';
import { cardSetSchema } from './card-sets';

/**
 * Where a set lived and what it was, carried by LogSet and EditSet: when another device has
 * removed the set (DeleteSet), its card (RemoveExercise) or replaced the card in a running
 * workout, the command brings the card and the set back instead of losing the work
 * (decisions/commands.md). `set.id` is the command's setId.
 */
export const lostSetSchema = z.strictObject({
  workoutId: uuidSchema,
  exerciseId: uuidSchema,
  position: positionSchema,
  set: cardSetSchema,
});
export type LostSet = z.infer<typeof lostSetSchema>;
