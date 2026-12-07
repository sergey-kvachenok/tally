import type { ReadModel, TableRow } from '@tally/shared/commands';
import type { LocalizedName } from '@tally/shared/i18n';
import type { TableName, UserExercise, WorkoutSet } from '@tally/shared/model';

// What the phone's store reads beyond the appliers' ReadModel: batched reads (one statement
// per table, never one per row) and the history the placeholders come from ("как в прошлый
// раз", requirements "Откуда берётся история"; full progression S5).

/** A card exercise as the store needs it: its live row, name and every id whose history counts. */
export type ExerciseLookup = {
  /** The live library row (a merged row is followed to the row it was merged into). */
  readonly live: UserExercise;
  readonly name: LocalizedName | null;
  /** The live id and the ids merged into it, sorted. */
  readonly aliases: readonly string[];
};

export type PhoneReadModel = ReadModel & {
  /** Every set of a workout's cards, one statement. */
  getSetsOfWorkout(workoutId: string): readonly WorkoutSet[];
  /** Rows of one table by id, one statement; missing ids are absent. */
  getRowsByIds<T extends TableName>(table: T, ids: readonly string[]): readonly TableRow[T][];
  /** Card exercise ids → live row, name, aliases; a missing or nameless row is absent. */
  getExerciseLookup(exerciseIds: readonly string[]): ReadonlyMap<string, ExerciseLookup>;
  /**
   * Per key, the done sets of the most recent finished workout (not deleted, not
   * `exceptWorkoutId`) with a done set of any of its aliases; by card position, then set
   * number. One statement for all keys; a key without history is absent.
   */
  getPreviousSetsOf(
    aliasesByKey: ReadonlyMap<string, readonly string[]>,
    exceptWorkoutId: string,
  ): ReadonlyMap<string, readonly WorkoutSet[]>;
};
