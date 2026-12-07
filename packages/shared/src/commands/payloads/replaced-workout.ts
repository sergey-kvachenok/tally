import { z } from 'zod';

import { setSchema } from '../../model/set';
import { workoutExerciseSchema, workoutSchema } from '../../model/workout';
import { workoutDraftSchema } from '../../model/workout-draft';
import { REPLACED_UNDO } from '../../model/workout-constants';
import { cardNoteSchema, skipFieldsConsistent } from './card-content';
import { DUPLICATE_MESSAGE, isUnique, setPlanShape, workoutStartShape } from './fields';

// What "Undo" of "Start new" needs of the workout the start replaced (decisions/commands.md),
// kept small enough for one envelope. Finished by the start (it had done sets, the server has
// it): its id, to reopen it. Deleted (no done set): the workout made again from its start
// fields, its cards' own fields in order, their pending sets as plans, its notes, the draft.

const compactCardSchema = skipFieldsConsistent(
  z.strictObject({
    workoutExerciseId: workoutExerciseSchema.shape.id,
    ...workoutExerciseSchema.pick({
      exerciseId: true,
      plannedPosition: true,
      status: true,
      skipReason: true,
      skippedAt: true,
      restSec: true,
      supersetGroupId: true,
      replacedFromExerciseId: true,
    }).shape,
    sets: z.array(z.strictObject({ id: setSchema.shape.id, ...setPlanShape })),
    note: cardNoteSchema.nullable(),
  }),
);

const restoreSchema = z.strictObject({
  kind: z.literal(REPLACED_UNDO.Restore),
  workoutId: workoutSchema.shape.id,
  workout: z.strictObject(workoutStartShape),
  cards: z.array(compactCardSchema),
  /** The workout note (a workout has at most one). */
  notes: z.array(cardNoteSchema).max(1),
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

/** Card, set and note ids repeat nowhere in a snapshot. */
const idsUnique = (r: z.infer<typeof restoreSchema>): boolean => {
  const notes = [...r.cards.flatMap((c) => (c.note === null ? [] : [c.note])), ...r.notes];
  return [
    r.cards.map((c) => c.workoutExerciseId),
    r.cards.flatMap((c) => c.sets.map((s) => s.id)),
    notes.map((n) => n.noteId),
  ].every(isUnique);
};

export const replacedWorkoutSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal(REPLACED_UNDO.Reopen), workoutId: workoutSchema.shape.id }),
  restoreSchema.refine(idsUnique, { error: DUPLICATE_MESSAGE }),
]);
export type ReplacedWorkout = z.infer<typeof replacedWorkoutSchema>;
export type ReplacedRestore = z.infer<typeof restoreSchema>;
