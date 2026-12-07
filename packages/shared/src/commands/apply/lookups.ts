import type { Note } from '../../model/note';
import type { WorkoutSet } from '../../model/set';
import type { Workout, WorkoutExercise } from '../../model/workout';
import { SET_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import type { ReadModel } from './read-model';
import { isLater, refuse } from './row-change-builders';

// Lookups that refuse instead of returning null, so every applier reads the same way:
//   const set = findSet(model, payload); if (isRefusal(set)) return set;

export const isRefusal = (value: object): value is ApplyRefusal => 'refusal' in value;

/** A workout that exists and is not in the trash. */
export const findWorkout = (model: ReadModel, workoutId: string): Workout | ApplyRefusal => {
  const workout = model.getWorkout(workoutId);
  if (workout?.deletedAt !== null) {
    return refuse(REFUSAL_REASON.WorkoutNotFound);
  }
  return workout;
};

export const findCard = (model: ReadModel, id: string): WorkoutExercise | ApplyRefusal =>
  model.getWorkoutExercise(id) ?? refuse(REFUSAL_REASON.WorkoutExerciseNotFound);

/** A set addressed by its id and its card; a set on another card is refused, never guessed. */
export const findSet = (
  model: ReadModel,
  ref: { readonly setId: string; readonly workoutExerciseId: string },
): WorkoutSet | ApplyRefusal => {
  const set = model.getSet(ref.setId);
  if (set === null) return refuse(REFUSAL_REASON.SetNotFound);
  if (set.workoutExerciseId !== ref.workoutExerciseId) {
    return refuse(REFUSAL_REASON.SetExerciseMismatch);
  }
  return set;
};

/**
 * The workout of a set, through its card; not in the trash unless `inTrash` (a LogSet writes
 * into a workout in the trash, so the set is there when it is restored).
 */
export const findSetWorkout = (
  model: ReadModel,
  set: WorkoutSet,
  inTrash = false,
): Workout | ApplyRefusal => {
  const card = findCard(model, set.workoutExerciseId);
  if (isRefusal(card)) return card;
  const workout = model.getWorkout(card.workoutId);
  return workout !== null && inTrash ? workout : findWorkout(model, card.workoutId);
};

/** The latest doneAt of the workout's done sets, or null when none is done. */
export const lastDoneAtOf = (model: ReadModel, workoutId: string): string | null =>
  model
    .getExercisesOfWorkout(workoutId)
    .flatMap((card) => model.getSetsOfExercise(card.id))
    .reduce<string | null>(
      (last, set) =>
        set.status !== SET_STATUS.Done || set.doneAt === null
          ? last
          : last === null || isLater(set.doneAt, last)
            ? set.doneAt
            : last,
      null,
    );

/** The workout of a set must still be running for live gestures (Start set, the draft). */
export const checkSetWorkoutOpen = (model: ReadModel, set: WorkoutSet): ApplyRefusal | null => {
  const workout = findSetWorkout(model, set);
  if (isRefusal(workout)) return workout;
  return workout.finishedAt === null ? null : refuse(REFUSAL_REASON.WorkoutFinished);
};

/** A new set row needs its card, a free id and a free number on that card. */
export const checkNewSet = (
  model: ReadModel,
  set: { readonly id: string; readonly workoutExerciseId: string; readonly setNo: number },
): ApplyRefusal | null => {
  const card = findCard(model, set.workoutExerciseId);
  if (isRefusal(card)) return card;
  if (model.getSet(set.id) !== null) return refuse(REFUSAL_REASON.SetExists);
  const taken = model.getSetsOfExercise(set.workoutExerciseId).some((s) => s.setNo === set.setNo);
  return taken ? refuse(REFUSAL_REASON.SetNoTaken) : null;
};

export const findNote = (model: ReadModel, id: string): Note | ApplyRefusal =>
  model.getNote(id) ?? refuse(REFUSAL_REASON.NoteNotFound);

/**
 * A delete never removes a row a later command wrote (by clientTs: another device's work that
 * reached the server first). It is refused instead; the deleting device keeps the refused
 * command quarantined until its user decides (decisions/commands.md).
 */
export const checkNotWrittenLater = (
  command: { readonly clientTs: string },
  rows: readonly { readonly clientTs: string }[],
): ApplyRefusal | null =>
  rows.some((row) => isLater(row.clientTs, command.clientTs))
    ? refuse(REFUSAL_REASON.WrittenLater)
    : null;
