import type { WorkoutSet } from '../../model/set';
import type { UiEvent } from '../../model/ui-event';
import type { UserSettings } from '../../model/user';
import type { Workout, WorkoutExercise } from '../../model/workout';
import type { TABLE_NAME } from '../../model/table-name';

/**
 * The synchronous lookups a pure applier needs. The phone implements it over SQLite, tests
 * and the convergence suite over createMemoryModel. Rows are camelCase row-schema shapes.
 */
export type ReadModel = {
  /** The owner whose state this model holds (auth.uid() on the server). */
  readonly userId: string;
  getWorkout(id: string): Workout | null;
  /** The workout with finishedAt and deletedAt null; at most one per user. */
  getActiveWorkout(userId: string): Workout | null;
  getWorkoutExercise(id: string): WorkoutExercise | null;
  /** Cards of a workout ordered by position. */
  getExercisesOfWorkout(workoutId: string): readonly WorkoutExercise[];
  getSet(id: string): WorkoutSet | null;
  /** Sets of a card ordered by setNo. */
  getSetsOfExercise(workoutExerciseId: string): readonly WorkoutSet[];
  getSettings(userId: string): UserSettings | null;
};

/** Row type of every table a command writes; RowChange is typed through it. */
export type TableRow = {
  [TABLE_NAME.Workouts]: Workout;
  [TABLE_NAME.WorkoutExercises]: WorkoutExercise;
  [TABLE_NAME.Sets]: WorkoutSet;
  [TABLE_NAME.UserSettings]: UserSettings;
  [TABLE_NAME.UiEvents]: UiEvent;
};
