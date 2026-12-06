import { z } from 'zod';

import { setSchema } from '../../model/set';
import { DUPLICATE_MESSAGE, isUnique } from './fields';

// The sets a card command creates (AddExercise, ReplaceExercise): every column of a set row
// except owner, card, clocks and the derived overrun. A new card's sets are pending with null
// values; the inverse of RemoveExercise carries the removed sets exactly as they were.

export const cardSetSchema = z.strictObject(
  setSchema.omit({
    userId: true,
    workoutExerciseId: true,
    createdAt: true,
    updatedAt: true,
    clientTs: true,
    restOverrunSec: true,
  }).shape,
);
export type CardSet = z.infer<typeof cardSetSchema>;

/** Sets of one card: ids and set numbers never repeat. */
export const cardSetsSchema = z
  .array(cardSetSchema)
  .refine((sets) => isUnique(sets.map((set) => set.id)), { error: DUPLICATE_MESSAGE })
  .refine((sets) => isUnique(sets.map((set) => set.setNo)), { error: DUPLICATE_MESSAGE });
