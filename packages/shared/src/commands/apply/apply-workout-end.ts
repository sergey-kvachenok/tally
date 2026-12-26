import { TABLE_NAME } from '../../model/row-change-tables';
import { WORKOUT_STATE, workoutSchema } from '../../model/workout';
import { hasDoneSet, isDone } from '../../workout/card-sets';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { type Applier, APPLY_PROBLEM } from './apply-result';
import { cardsRemoved, cardsRestored } from './card-changes';
import { applied, deleteRow, insertRow, refuse, upsertRow } from './row-change-builders';
import { runningWorkoutOf } from './running-workout-of';

// How a running workout ends (requirements 5.2, 5.5): with a done set it goes to the history, without one
// nothing is left of it (decisions/commands.md, "A workout ends in one of two ways").

/**
 * «Завершить тренировку»: an exercise without a done set goes with its sets, the undone sets of the others
 * stay. A clock set back before the start gives no end: which it was is not known.
 */
export const applyFinishWorkout: Applier<typeof COMMAND_KIND.FinishWorkout> = (model, command) => {
  const { id, finishedAt } = command.payload;
  const running = runningWorkoutOf(model, id);
  if (!running.ok) return running;
  const { workout } = running;
  const sets = model.getWorkoutSets(model.getWorkoutExercises(id).map((card) => card.id));
  if (!hasDoneSet(sets)) return refuse(REFUSAL_REASON.WorkoutNothingDone);
  const begun = new Set(sets.filter(isDone).map(({ workoutExerciseId }) => workoutExerciseId));
  const isKnown = finishedAt >= workout.startedAt;
  const finished = {
    ...workout,
    state: WORKOUT_STATE.Finished,
    finishedAt: isKnown ? finishedAt : null,
  };
  const { changes } = cardsRemoved(model, id, (card) => !begun.has(card.id));
  const all = [...changes, upsertRow(TABLE_NAME.Workouts, finished)];
  return isKnown ? applied(all) : { ok: true, changes: all, problem: APPLY_PROBLEM.EndBeforeStart };
};

/** «Отменить тренировку»: nothing was done, so the workout goes with its cards and their sets. */
export const applyCancelWorkout: Applier<typeof COMMAND_KIND.CancelWorkout> = (model, command) => {
  const { id } = command.payload;
  const running = runningWorkoutOf(model, id);
  if (!running.ok) return running;
  const { changes, removed } = cardsRemoved(model, id, () => true);
  if (hasDoneSet(removed.flatMap(({ sets }) => sets))) {
    return refuse(REFUSAL_REASON.WorkoutSetDone);
  }
  return applied([...changes, deleteRow(TABLE_NAME.Workouts, id)], {
    kind: COMMAND_KIND.RestoreWorkout,
    payload: {
      ...workoutSchema.parse(running.workout),
      state: WORKOUT_STATE.Running,
      cards: [...removed],
    },
  });
};

/** The «Отменить» of that: the rows as they were, unless another workout runs by now. */
export const applyRestoreWorkout: Applier<typeof COMMAND_KIND.RestoreWorkout> = (
  model,
  command,
) => {
  const { cards, ...workout } = command.payload;
  if (model.getWorkout(workout.id) !== null) return refuse(REFUSAL_REASON.WorkoutExists);
  if (model.getRunningWorkout() !== null) return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  const own = [...new Set(cards.flatMap(({ exerciseId }) => exerciseId ?? []))];
  // One of the archive comes back as it stood; of a deleted one there is nothing to come back to.
  if (own.length > 0 && model.rows(TABLE_NAME.Exercises, own).length < own.length) {
    return refuse(REFUSAL_REASON.ExerciseNotFound);
  }
  return applied([
    insertRow(TABLE_NAME.Workouts, workout),
    ...cardsRestored(model, workout.id, cards),
  ]);
};
