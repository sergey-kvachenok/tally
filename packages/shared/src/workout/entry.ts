import { newExerciseSets } from '../exercise/exercise-form';
import { type SettingDefaults, resolveSettings, resolveSteps } from '../exercise/exercise-settings';
import { hasTime, type Recording, recordingOf } from '../exercise/exercise-type';
import { type ExerciseSettings, type SetValues, setValuesSchema } from '../model/exercise';
import type { NamedExercise } from '../model/named-exercise';
import type { CardSettings } from '../model/workout';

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

/** The numbers a card can start with, by where they come from; none of a source that has no sets. */
export type StartSources = {
  /** The sets of the exercise in the library, in their order. */
  readonly library: readonly SetValues[];
};

/**
 * The sets a new card starts with, in the units they were entered in: those of the first source that has
 * any, and one empty set when none has. This is the one place that chooses the source: «Прошлый раз»
 * and «Лучший раз» join it here.
 */
export const startSets = (
  { library }: StartSources,
  newId: () => string,
): readonly (SetValues & { readonly id: string })[] =>
  library.length === 0
    ? newExerciseSets(newId).map((set) => ({ id: set.id, ...setValuesSchema.parse(set) }))
    : library.map((values) => ({ id: newId(), ...setValuesSchema.parse(values) }));
