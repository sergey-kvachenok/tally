import { type SettingDefaults, resolveSettings, resolveSteps } from '../exercise/exercise-settings';
import { hasTime, type Recording } from '../exercise/exercise-type';
import { EMPTY_SET_VALUES } from '../exercise/set-editor';
import { cardioFieldsOf, cardioFlagsOf } from '../model/cardio-fields';
import { type ExerciseSettings, type SetValues, setValuesSchema } from '../model/exercise';
import type { CardSettings } from '../model/workout';

// How an exercise enters a workout (requirements 3.2 «С чего начинается тренировка»).

/**
 * Whether an exercise can be put into a workout: one with a time comes with the timer of a set (step
 * 10b), and until then the list does not offer it and the command refuses it.
 */
export const entersWorkout = (exercise: Recording): boolean => !hasTime(exercise);

/** What a card keeps of how the library has the exercise now. */
export const cardSettingsOf = (
  exercise: ExerciseSettings & Recording,
  defaults: SettingDefaults,
): CardSettings => ({
  type: exercise.type,
  ...cardioFlagsOf(cardioFieldsOf(exercise)),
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
  (library.length === 0 ? [EMPTY_SET_VALUES] : library).map((values) => ({
    id: newId(),
    ...setValuesSchema.parse(values),
  }));
