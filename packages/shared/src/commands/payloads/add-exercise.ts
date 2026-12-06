import { z } from 'zod';

import { noteSchema } from '../../model/note';
import { workoutExerciseSchema } from '../../model/workout';
import { WORKOUT_EXERCISE_STATUS } from '../../model/workout-constants';
import { cardSetsSchema } from './card-sets';

// AddExercise: a card with its sets at `position` (clamped to the end; later cards move down
// by one). The same payload restores a removed card (the inverse of RemoveExercise): card
// fields, sets and the card note exactly as they were. supersetGroupId must be null until S4:
// no group exists before GroupSuperset, so a non-null id is refused (superset_group_not_found).

const SKIP_FIELDS_MESSAGE = 'skip_fields_only_when_skipped';

export const cardNoteSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  text: noteSchema.shape.text,
});

export const addExercisePayloadSchema = z
  .strictObject({
    workoutExerciseId: workoutExerciseSchema.shape.id,
    ...workoutExerciseSchema.pick({
      workoutId: true,
      exerciseId: true,
      position: true,
      plannedPosition: true,
      status: true,
      skipReason: true,
      skippedAt: true,
      restSec: true,
      supersetGroupId: true,
      replacedFromExerciseId: true,
    }).shape,
    sets: cardSetsSchema,
    note: cardNoteSchema.nullable(),
  })
  .refine(
    (card) =>
      card.status === WORKOUT_EXERCISE_STATUS.Skipped ||
      (card.skipReason === null && card.skippedAt === null),
    { error: SKIP_FIELDS_MESSAGE },
  );
export type AddExercisePayload = z.infer<typeof addExercisePayloadSchema>;
