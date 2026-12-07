import type { Workout } from '../../model/workout';
import { REPLACED_UNDO } from '../../model/workout-constants';
import { workoutStartOf } from '../payloads/fields';
import type { ReplacedWorkout } from '../payloads/replaced-workout';
import { cardNoteOf } from './card-rows';
import { lastDoneAtOf } from './lookups';
import type { ReadModel } from './read-model';

/**
 * What "Undo" of "Start new" needs of the workout the start replaces (decisions/commands.md):
 * finished by the start (a done set), its id; deleted, a compact snapshot.
 */
export const replacedWorkoutOf = (model: ReadModel, workout: Workout): ReplacedWorkout => {
  if (lastDoneAtOf(model, workout.id) !== null) {
    return { kind: REPLACED_UNDO.Reopen, workoutId: workout.id };
  }
  const draft = model.getWorkoutDraft(workout.id);
  const workoutNote = model.getNotesOfWorkout(workout.id).find((n) => n.workoutExerciseId === null);
  return {
    kind: REPLACED_UNDO.Restore,
    workoutId: workout.id,
    workout: workoutStartOf(workout),
    cards: model.getExercisesOfWorkout(workout.id).map((card) => {
      const note = cardNoteOf(model, card);
      return {
        workoutExerciseId: card.id,
        exerciseId: card.exerciseId,
        plannedPosition: card.plannedPosition,
        status: card.status,
        skipReason: card.skipReason,
        skippedAt: card.skippedAt,
        restSec: card.restSec,
        supersetGroupId: card.supersetGroupId,
        replacedFromExerciseId: card.replacedFromExerciseId,
        sets: model.getSetsOfExercise(card.id).map((set) => ({
          id: set.id,
          setNo: set.setNo,
          roundNo: set.roundNo,
          setType: set.setType,
          typeSource: set.typeSource,
          inputUnit: set.inputUnit,
          plannedWeightKg: set.plannedWeightKg,
          plannedReps: set.plannedReps,
          plannedSeconds: set.plannedSeconds,
          plannedRestSec: set.plannedRestSec,
        })),
        note: note === null ? null : { noteId: note.id, text: note.text },
      };
    }),
    notes: workoutNote === undefined ? [] : [{ noteId: workoutNote.id, text: workoutNote.text }],
    draft:
      draft === null
        ? null
        : {
            workoutExerciseId: draft.workoutExerciseId,
            setId: draft.setId,
            weightKg: draft.weightKg,
            reps: draft.reps,
            seconds: draft.seconds,
            distanceM: draft.distanceM,
            rpe: draft.rpe,
            inputUnit: draft.inputUnit,
            inputValue: draft.inputValue,
          },
  };
};
