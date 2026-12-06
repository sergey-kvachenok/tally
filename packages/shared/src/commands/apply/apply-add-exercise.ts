import { TABLE_NAME } from '../../model/table-name';
import type { WorkoutExercise } from '../../model/workout';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { checkNewCardSets, findExercise } from './card-lookups';
import { cardSetChanges, shiftCards } from './card-rows';
import { findWorkout, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, newRowClocks, refuse, upsertRow } from './row-change-builders';

type AddExercise = CommandOf<typeof COMMAND_KIND.AddExercise>;

/** Everything a new card needs: its workout, a free id, known exercises, free set and note ids. */
const checkNewCard = (model: ReadModel, { payload: p }: AddExercise): ApplyRefusal | null => {
  const workout = findWorkout(model, p.workoutId);
  if (isRefusal(workout)) return workout;
  if (model.getWorkoutExercise(p.workoutExerciseId) !== null) {
    return refuse(REFUSAL_REASON.WorkoutExerciseExists);
  }
  for (const exerciseId of [p.exerciseId, p.replacedFromExerciseId]) {
    const exercise = exerciseId === null ? null : findExercise(model, exerciseId);
    if (exercise !== null && isRefusal(exercise)) return exercise;
  }
  // Groups are created by GroupSuperset (S4); until then no group exists to point at.
  if (p.supersetGroupId !== null) return refuse(REFUSAL_REASON.SupersetGroupNotFound);
  if (p.position > model.getExercisesOfWorkout(p.workoutId).length) {
    return refuse(REFUSAL_REASON.PositionOutOfRange);
  }
  if (p.note !== null && model.getNote(p.note.noteId) !== null) {
    return refuse(REFUSAL_REASON.NoteExists);
  }
  return checkNewCardSets(model, p.sets);
};

/** "+ exercise": the card enters at its position with its sets (and note); undo removes it. */
export const applyAddExercise: Applier<typeof COMMAND_KIND.AddExercise> = (
  model,
  command,
  clock,
) => {
  const refused = checkNewCard(model, command);
  if (refused !== null) return refused;
  const { workoutExerciseId: id, sets, note, ...fields } = command.payload;
  const card: WorkoutExercise = {
    id,
    userId: model.userId,
    ...fields,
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
