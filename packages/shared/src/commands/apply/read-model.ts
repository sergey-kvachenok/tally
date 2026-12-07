import type { LocalizedNames } from '../../i18n/localized-name';
import type { Note } from '../../model/note';
import type { WorkoutSet } from '../../model/set';
import type { UiEvent } from '../../model/ui-event';
import type { UserSettings } from '../../model/user';
import type { UserExercise } from '../../model/user-exercise';
import type { WorkoutDraft } from '../../model/workout-draft';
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
  /** A library row of this user (own or catalog layer). */
  getExercise(id: string): UserExercise | null;
  /** The live (not merged) library row of a catalog exercise; at most one per user. */
  getExerciseByCatalogId(catalogId: string): UserExercise | null;
  /** Whether the shared catalog has this exercise (retired ones included). */
  hasCatalogExercise(catalogId: string): boolean;
  /** Names of a catalog exercise per locale ({} when unknown): toasts that name a card. */
  getCatalogNames(catalogId: string): LocalizedNames;
  getNote(id: string): Note | null;
  /** Notes of a workout (the workout note and every card note), in id order. */
  getNotesOfWorkout(workoutId: string): readonly Note[];
  /** The phone-only draft of a workout (its active row); the server model has none. */
  getWorkoutDraft(workoutId: string): WorkoutDraft | null;
};

/** Row type of every table a command writes; RowChange is typed through it. */
export type TableRow = {
  [TABLE_NAME.Workouts]: Workout;
  [TABLE_NAME.WorkoutExercises]: WorkoutExercise;
  [TABLE_NAME.Sets]: WorkoutSet;
  [TABLE_NAME.UserSettings]: UserSettings;
  [TABLE_NAME.UiEvents]: UiEvent;
  [TABLE_NAME.UserExercises]: UserExercise;
  [TABLE_NAME.Notes]: Note;
  [TABLE_NAME.WorkoutDrafts]: WorkoutDraft;
};
