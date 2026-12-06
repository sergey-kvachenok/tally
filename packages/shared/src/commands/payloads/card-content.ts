import { z } from 'zod';

import { noteSchema } from '../../model/note';
import { workoutExerciseSchema } from '../../model/workout';
import { WORKOUT_EXERCISE_STATUS } from '../../model/workout-constants';
import { cardSetsSchema } from './card-sets';

// What a card command carries of the card itself (AddExercise, ReplaceExercise): its id, its
// exercise, its own fields, its sets as rows and its note. Where it stands (workout, position)
// and the exercise it replaced are the command's.

const SKIP_FIELDS_MESSAGE = 'skip_fields_only_when_skipped';

export const cardNoteSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  text: noteSchema.shape.text,
});

export const cardContentShape = {
  workoutExerciseId: workoutExerciseSchema.shape.id,
  ...workoutExerciseSchema.pick({
    exerciseId: true,
    plannedPosition: true,
    status: true,
    skipReason: true,
    skippedAt: true,
    restSec: true,
    supersetGroupId: true,
  }).shape,
  sets: cardSetsSchema,
  note: cardNoteSchema.nullable(),
};

type SkipFields = {
  readonly status: string;
  readonly skipReason: string | null;
  readonly skippedAt: string | null;
};

/** The check constraint of 0007: a skip reason and time only on a skipped card. */
export const skipFieldsConsistent = <T extends SkipFields>(schema: z.ZodType<T>) =>
  schema.refine(
    (card) =>
      card.status === WORKOUT_EXERCISE_STATUS.Skipped ||
      (card.skipReason === null && card.skippedAt === null),
    { error: SKIP_FIELDS_MESSAGE },
  );

/** A card ReplaceExercise puts in place of another (position and replacedFrom are derived). */
export const cardContentSchema = skipFieldsConsistent(z.strictObject(cardContentShape));
export type CardContent = z.infer<typeof cardContentSchema>;
