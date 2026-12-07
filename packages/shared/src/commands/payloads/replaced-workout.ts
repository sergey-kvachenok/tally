import { z } from 'zod';

import { workoutExerciseSchema, workoutSchema } from '../../model/workout';
import { workoutDraftSchema } from '../../model/workout-draft';
import { cardContentShape, cardNoteSchema, skipFieldsConsistent } from './card-content';
import { workoutStartShape } from './fields';

/**
 * The running workout a "Start new" replaced, whole, carried by the inverse DiscardWorkout so
 * "Undo" brings it back as it was (decisions/commands.md): its start fields, its cards in
 * position order (content, sets, note, the exercise their place first had), its notes without
 * a card and the phone's draft.
 */
export const replacedWorkoutSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  workout: z.strictObject(workoutStartShape),
  cards: z.array(
    skipFieldsConsistent(
      z.strictObject({
        ...cardContentShape,
        replacedFromExerciseId: workoutExerciseSchema.shape.replacedFromExerciseId,
      }),
    ),
  ),
  notes: z.array(cardNoteSchema),
  draft: z
    .strictObject(
      workoutDraftSchema.omit({
        id: true,
        userId: true,
        createdAt: true,
        updatedAt: true,
        clientTs: true,
      }).shape,
    )
    .nullable(),
});
export type ReplacedWorkout = z.infer<typeof replacedWorkoutSchema>;
