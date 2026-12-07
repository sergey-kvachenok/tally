import type { LocalizedName } from '@tally/shared/i18n';
import type { Equipment, ExerciseType } from '@tally/shared/model';

/**
 * One line of the exercise search sheet: a live library row (exerciseId) or a catalog
 * exercise the account has not touched yet (exerciseId null: first touch = UpsertExercise).
 */
export type ExerciseOption = {
  readonly key: string;
  readonly exerciseId: string | null;
  readonly catalogId: string | null;
  readonly name: LocalizedName;
  /** Every catalog synonym in every locale: the search matches them too. */
  readonly synonyms: readonly string[];
  readonly type: ExerciseType;
  readonly equipment: Equipment | null;
  readonly stepKg: number;
  readonly stepLb: number;
};

/** Where the sheet reads its options: SQLite on the phone, a fixture in web previews. */
export type ExerciseOptionsSource = () => readonly ExerciseOption[];

let source: ExerciseOptionsSource = () => [];

export const registerExerciseOptions = (next: ExerciseOptionsSource): void => {
  source = next;
};

/** The options now (an empty list until the runtime registered its source). */
export const readExerciseOptions = (): readonly ExerciseOption[] => source();
