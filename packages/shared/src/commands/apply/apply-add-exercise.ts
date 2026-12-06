import { TABLE_NAME } from '../../model/table-name';
import type { WorkoutExercise } from '../../model/workout';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { checkNewCardSets, liveExerciseId } from './card-lookups';
import { cardSetChanges, shiftCards } from './card-rows';
import { findWorkout, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, newRowClocks, refuse, upsertRow } from './row-change-builders';

type AddExercise = CommandOf<typeof COMMAND_KIND.AddExercise>;
type CardRefs = Pick<WorkoutExercise, 'exerciseId' | 'replacedFromExerciseId' | 'position'>;

/**
 * Everything a new card needs: its workout, a free id, known exercises (followed to the row
 * they were merged into), no group, free set and note ids. The position is clamped to the end,
 * so a card added on another device offline is never lost (decisions/commands.md).
 */
const newCardRefs = (model: ReadModel, { payload: p }: AddExercise): CardRefs | ApplyRefusal => {
  const workout = findWorkout(model, p.workoutId);
  if (isRefusal(workout)) return workout;
  if (model.getWorkoutExercise(p.workoutExerciseId) !== null) {
    return refuse(REFUSAL_REASON.WorkoutExerciseExists);
  }
  const exerciseId = liveExerciseId(model, p.exerciseId);
  if (typeof exerciseId !== 'string') return exerciseId;
  const from =
    p.replacedFromExerciseId === null ? null : liveExerciseId(model, p.replacedFromExerciseId);
  if (from !== null && typeof from !== 'string') return from;
  // Until S4 no group exists (GroupSuperset creates them), so any group id is refused.
  if (p.supersetGroupId !== null) return refuse(REFUSAL_REASON.SupersetGroupNotFound);
  if (p.note !== null && model.getNote(p.note.noteId) !== null) {
    return refuse(REFUSAL_REASON.NoteExists);
  }
  const refused = checkNewCardSets(model, p.sets);
  if (refused !== null) return refused;
  const count = model.getExercisesOfWorkout(p.workoutId).length;
  return { exerciseId, replacedFromExerciseId: from, position: Math.min(p.position, count) };
};

/** "+ exercise": the card enters at its position with its sets (and note); undo removes it. */
export const applyAddExercise: Applier<typeof COMMAND_KIND.AddExercise> = (
  model,
  command,
  clock,
) => {
  const refs = newCardRefs(model, command);
  if (isRefusal(refs)) return refs;
  const { workoutExerciseId: id, sets, note, ...fields } = command.payload;
  const card: WorkoutExercise = {
    id,
    userId: model.userId,
    ...fields,
    ...refs,
    ...newRowClocks(command, clock),
  };
  const noteRow =
    note === null
      ? []
      : [
          upsertRow(
            TABLE_NAME.Notes,
            {
              id: note.noteId,
              userId: model.userId,
              workoutId: card.workoutId,
              workoutExerciseId: id,
              text: note.text,
              ...newRowClocks(command, clock),
            },
            command,
          ),
        ];
  const changes = [
    ...shiftCards(model, command, { workoutId: card.workoutId, position: card.position, delta: 1 }),
    upsertRow(TABLE_NAME.WorkoutExercises, card, command),
    ...cardSetChanges(model, command, clock, id, sets),
    ...noteRow,
  ];
  return applied(changes, {
    kind: COMMAND_KIND.RemoveExercise,
    payload: { workoutExerciseId: id },
  });
};
