import { TABLE_NAME } from '../../model/table-name';
import type { Workout } from '../../model/workout';
import { FINISH_KIND, SET_STATUS } from '../../model/workout-constants';
import type { Command } from '../command';
import type { ReplacedWorkout } from '../payloads/replaced-workout';
import { workoutStartOf } from '../payloads/fields';
import { cardContentOf } from './card-rows';
import { clearDraft } from './draft-rows';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';

/** Row keys of a draft that the snapshot leaves out: the workout and the clocks name them. */
const DRAFT_ROW_KEYS: readonly string[] = ['id', 'userId', 'createdAt', 'updatedAt', 'clientTs'];
import { deleteRow, isLater, updateRow } from './row-change-builders';

/**
 * A workout gone with its cards, sets, notes and the phone's draft. Children are deleted
 * explicitly so every consumer converges without relying on cascades (the phone's SQLite has
 * no foreign keys on).
 */
export const workoutDeletion = (
  model: ReadModel,
  command: Command,
  workoutId: string,
): RowChange[] => {
  const cards = model.getExercisesOfWorkout(workoutId);
  const sets = cards.flatMap((card) => model.getSetsOfExercise(card.id));
  return [
    ...model
      .getNotesOfWorkout(workoutId)
      .map((note) => deleteRow(TABLE_NAME.Notes, note.id, command)),
    ...sets.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
    ...cards.map((card) => deleteRow(TABLE_NAME.WorkoutExercises, card.id, command)),
    deleteRow(TABLE_NAME.Workouts, workoutId, command),
    ...clearDraft(model, command, workoutId),
  ];
};

/**
 * "Start new" closes the running workout it replaces (decisions/commands.md): with a done set
 * it is finished automatically at its last doneAt (never before its start), without one it is
 * gone like a discard.
 */
export const closeReplacedWorkout = (
  model: ReadModel,
  command: Command,
  workout: Workout,
): RowChange[] => {
  const doneAts = model
    .getExercisesOfWorkout(workout.id)
    .flatMap((card) => model.getSetsOfExercise(card.id))
    .flatMap((set) => (set.status === SET_STATUS.Done && set.doneAt !== null ? [set.doneAt] : []));
  if (doneAts.length === 0) return workoutDeletion(model, command, workout.id);
  const finishedAt = doneAts.reduce(
    (last, at) => (isLater(at, last) ? at : last),
    workout.startedAt,
  );
  return [
    updateRow(
      TABLE_NAME.Workouts,
      workout.id,
      { finishedAt, finishKind: FINISH_KIND.Auto },
      command,
    ),
  ];
};

/** The replaced workout whole, as the undo of the start brings it back (bringBackReplaced). */
export const replacedWorkoutOf = (model: ReadModel, workout: Workout): ReplacedWorkout => {
  const draft = model.getWorkoutDraft(workout.id);
  return {
    workoutId: workout.id,
    workout: workoutStartOf(workout),
    cards: model.getExercisesOfWorkout(workout.id).map((card) => ({
      ...cardContentOf(model, card, true),
      replacedFromExerciseId: card.replacedFromExerciseId,
    })),
    notes: model
      .getNotesOfWorkout(workout.id)
      .filter((note) => note.workoutExerciseId === null)
      .map((note) => ({ noteId: note.id, text: note.text })),
    draft:
      draft === null
        ? null
        : (Object.fromEntries(
            Object.entries(draft).filter(([key]) => !DRAFT_ROW_KEYS.includes(key)),
          ) as ReplacedWorkout['draft']),
  };
};
