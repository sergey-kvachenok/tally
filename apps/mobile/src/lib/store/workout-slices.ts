import type { ReadModel } from '@tally/shared/commands';
import { TABLE_NAME, type WorkoutExercise, type WorkoutSet } from '@tally/shared/model';

import type { AppState } from './app-state';
import { readAgain, readWhole, withIds } from './read-again';
import { reuseRow, type RowsById } from './stable-rows';
import type { TouchedRow } from './touched-rows';

// The slices of the running workout, of its cards and of their sets. They are read whole when a workout
// begins, ends or comes back; its other gestures read back what they wrote.

export type WorkoutSlices = Pick<
  AppState,
  'runningWorkout' | 'workoutExercises' | 'workoutExerciseIds' | 'workoutSets' | 'workoutSetIds'
>;

type Rows = {
  readonly runningWorkout: WorkoutSlices['runningWorkout'];
  readonly cards: RowsById<WorkoutExercise>;
  readonly sets: RowsById<WorkoutSet>;
};

const slicesOf = (previous: WorkoutSlices, { runningWorkout, ...rows }: Rows): WorkoutSlices => {
  const cards = withIds(rows.cards, ({ workoutId }) => workoutId, {
    rows: previous.workoutExercises,
    ids: previous.workoutExerciseIds,
  });
  const sets = withIds(rows.sets, ({ workoutExerciseId }) => workoutExerciseId, {
    rows: previous.workoutSets,
    ids: previous.workoutSetIds,
  });
  return {
    runningWorkout,
    workoutExercises: cards.rows,
    workoutExerciseIds: cards.ids,
    workoutSets: sets.rows,
    workoutSetIds: sets.ids,
  };
};

const runningRows = (model: ReadModel, previous: WorkoutSlices): Rows => {
  const runningWorkout = reuseRow(previous.runningWorkout, model.getRunningWorkout());
  const cards = runningWorkout === null ? [] : model.getWorkoutExercises(runningWorkout.id);
  const sets = cards.length === 0 ? [] : model.getWorkoutSets(cards.map(({ id }) => id));
  return {
    runningWorkout,
    cards: readWhole(previous.workoutExercises, cards),
    sets: readWhole(previous.workoutSets, sets),
  };
};

/** The slices after the `touched` rows were written; without them, read from the start. */
export const workoutSlices = (
  model: ReadModel,
  previous: WorkoutSlices,
  touched?: readonly TouchedRow[],
): WorkoutSlices =>
  slicesOf(
    previous,
    touched === undefined || touched.some(({ table }) => table === TABLE_NAME.Workouts)
      ? runningRows(model, previous)
      : {
          runningWorkout: previous.runningWorkout,
          cards: readAgain(model, TABLE_NAME.WorkoutExercises, previous.workoutExercises, touched),
          sets: readAgain(model, TABLE_NAME.WorkoutSets, previous.workoutSets, touched),
        },
  );
