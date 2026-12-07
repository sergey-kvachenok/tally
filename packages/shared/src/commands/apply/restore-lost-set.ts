import type { WorkoutSet } from '../../model/set';
import { TABLE_NAME } from '../../model/table-name';
import type { Workout, WorkoutExercise } from '../../model/workout';
import { WORKOUT_EXERCISE_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import type { CommandOf } from '../command';
import type { LostSet } from '../payloads/lost-set';
import { workoutStartOf } from '../payloads/fields';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Clock } from './apply-result';
import { liveExerciseId } from './card-lookups';
import { cardSetOf, shiftCards } from './card-rows';
import { findSet, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { newRowClocks, refuse, upsertRow } from './row-change-builders';
import { workoutForLostSet } from './restore-lost-workout';

// A set another device removed comes back with the LogSet / EditSet that carries it
// (decisions/commands.md): into its card if the card is still there, else the card returns
// first, with its own id and exercise, at its old position (clamped to the end); a discarded
// workout comes back first for a LogSet (restore-lost-workout.ts).

type SetCommand = CommandOf<typeof COMMAND_KIND.LogSet | typeof COMMAND_KIND.EditSet>;

export type FoundSet = {
  readonly set: WorkoutSet;
  /** The rows that bring the set (and its card) back; empty when the set was there. */
  readonly restored: readonly RowChange[];
};

/** The card the set returns to: the existing one, or the old card made again. */
const returningCard = (
  model: ReadModel,
  command: SetCommand,
  clock: Clock,
): { readonly changes: RowChange[] } | ApplyRefusal => {
  const { workoutExerciseId: id, restore } = command.payload;
  if (restore === undefined) return refuse(REFUSAL_REASON.SetNotFound);
  const existing = model.getWorkoutExercise(id);
  if (existing !== null) {
    return existing.workoutId === restore.workoutId
      ? { changes: [] }
      : refuse(REFUSAL_REASON.WorkoutExerciseMismatch);
  }
  const exerciseId = liveExerciseId(model, restore.exerciseId);
  if (typeof exerciseId !== 'string') return exerciseId;
  const position = Math.min(
    restore.position,
    model.getExercisesOfWorkout(restore.workoutId).length,
  );
  const card: WorkoutExercise = {
    id,
    userId: model.userId,
    workoutId: restore.workoutId,
    exerciseId,
    position,
    plannedPosition: null,
    status: WORKOUT_EXERCISE_STATUS.Pending,
    skipReason: null,
    skippedAt: null,
    restSec: null,
    supersetGroupId: null,
    replacedFromExerciseId: null,
    ...newRowClocks(command, clock),
  };
  return {
    changes: [
      ...shiftCards(model, command, { workoutId: restore.workoutId, position, delta: 1 }),
      upsertRow(TABLE_NAME.WorkoutExercises, card, command),
    ],
  };
};

/**
 * The set the command names, or the set brought back from its `restore`, with its card and,
 * for a LogSet, its workout (workoutForLostSet). A set number taken meanwhile on the card
 * moves the set after the last one.
 */
export const findOrRestoreSet = (
  model: ReadModel,
  command: SetCommand,
  clock: Clock,
): FoundSet | ApplyRefusal => {
  const found = findSet(model, command.payload);
  if (!isRefusal(found)) return { set: found, restored: [] };
  const { restore, setId, workoutExerciseId } = command.payload;
  if (found.refusal !== REFUSAL_REASON.SetNotFound || restore === undefined) return found;
  if (restore.set.id !== setId) return refuse(REFUSAL_REASON.InvalidPayload);
  const workout = workoutForLostSet(model, command, restore, clock);
  if (isRefusal(workout)) return workout;
  const card = returningCard(model, command, clock);
  if (isRefusal(card)) return card;
  const numbers = model.getSetsOfExercise(workoutExerciseId).map((s) => s.setNo);
  const setNo = numbers.includes(restore.set.setNo) ? Math.max(...numbers) + 1 : restore.set.setNo;
  const set: WorkoutSet = {
    ...restore.set,
    setNo,
    userId: model.userId,
    workoutExerciseId,
    restOverrunSec: restOverrunSec(restore.set.plannedRestSec, restore.set.actualRestSec),
    ...newRowClocks(command, clock),
  };
  const rows = [...workout, ...card.changes, upsertRow(TABLE_NAME.Sets, set, command)];
  return { set, restored: rows };
};

/**
 * The `restore` a LogSet / EditSet carries for a set of this model: where the set lives and the
 * set as it is now. null when the model does not have the set, its card or its workout.
 */
export const lostSetOf = (model: ReadModel, setId: string): LostSet | null => {
  const set = model.getSet(setId);
  const card = set === null ? null : model.getWorkoutExercise(set.workoutExerciseId);
  const workout = card === null ? null : model.getWorkout(card.workoutId);
  if (set === null || card === null || workout === null) return null;
  return lostSetFromRows(workout, card, set);
};

/** The same `restore` from rows the caller already holds (the screen's store). */
export const lostSetFromRows = (
  workout: Workout,
  card: WorkoutExercise,
  set: WorkoutSet,
): LostSet => ({
  workoutId: card.workoutId,
  workout: workoutStartOf(workout),
  exerciseId: card.exerciseId,
  position: card.position,
  set: cardSetOf(set),
});
