import { newExerciseSets } from '../exercise/exercise-form';
import { type SettingDefaults, resolveSettings, resolveSteps } from '../exercise/exercise-settings';
import { hasTime, type Recording, recordingOf } from '../exercise/exercise-type';
import { type ExerciseSettings, type SetValues, setValuesSchema } from '../model/exercise';
import type { NamedExercise } from '../model/named-exercise';
import type { CardSettings } from '../model/workout';
import type { PastTimes } from './past-times';

// How an exercise enters a workout (requirements 3.2 «С чего начинается тренировка»).

/**
 * Whether an exercise can be put into a workout: one with a time comes with the timer of a set (step
 * 6b), and until then the list does not offer it and the command refuses it.
 */
export const entersWorkout = (exercise: Recording): boolean => !hasTime(exercise);

/** Whether a card is of the user's own exercise, and so goes when that one is deleted (requirements 4.7). */
export const isCardOfOwn =
  (exerciseId: string) =>
  (card: NamedExercise): boolean =>
    card.exerciseId === exerciseId;

/** What a card keeps of how the library has the exercise now. */
export const cardSettingsOf = (
  exercise: ExerciseSettings & Recording,
  defaults: SettingDefaults,
): CardSettings => ({
  ...recordingOf(exercise),
  ...resolveSteps(exercise, defaults),
  distanceUnit: resolveSettings(exercise, defaults).distanceUnit,
});

/** The numbers a card can start with, by where they come from. */
export type StartSources = {
  /** The best and the last time of the exercise in the history. */
  readonly past: PastTimes;
  /** The sets of the exercise in the library, in their order; none when it has none. */
  readonly library: readonly SetValues[];
};

/**
 * The sets a new card starts with, in the units they were entered in (requirements 3.2 «Без программы»):
 * the done ones of the best time, of the last one when there is no best, those of the library when it was
 * never done, and one empty set when the library has none. This is the one place that chooses the source.
 */
export const startSets = (
  { past, library }: StartSources,
  newId: () => string,
): readonly (SetValues & { readonly id: string })[] => {
  const sets = (past.best ?? past.last)?.sets ?? library;
  return sets.length === 0
    ? newExerciseSets(newId).map((set) => ({ id: set.id, ...setValuesSchema.parse(set) }))
    : sets.map((values) => ({ id: newId(), ...setValuesSchema.parse(values) }));
};
