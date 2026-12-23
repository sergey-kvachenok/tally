import type { WeightUnit } from '../model/constants';
import type { ExerciseSettings, OwnExerciseType, PlannedSet } from '../model/exercise';
import {
  NO_EQUIPMENT,
  NO_WEIGHT_STEP,
  resolveSettings,
  type SettingDefaults,
} from './exercise-settings';
import { hasEquipment, mayRecord, type SetField } from './exercise-type';
import { emptiedSets, newSet, setsInUnit } from './set-editor';

// The changes of an exercise that reach both its settings and its sets (requirements 4.6).

type WithSets = ExerciseSettings & { readonly sets: readonly PlannedSet[] };

/** «Новое упражнение без настроек» has one set (requirements 2.3). */
const NEW_SETS_COUNT = 1;

/** The sets a new exercise begins with. */
export const newExerciseSets = (newId: () => string): readonly PlannedSet[] =>
  Array.from({ length: NEW_SETS_COUNT }, () => newSet(newId()));

/**
 * Another unit is chosen: the steps go, and every weight is read in it, rounded to the step the
 * exercise now has. The unit it already reads in changes nothing: an exercise without one of its own
 * goes on following the app's.
 */
export const switchWeightUnit = <E extends WithSets>(
  exercise: E,
  unit: WeightUnit,
  defaults: SettingDefaults,
): E => {
  if (resolveSettings(exercise, defaults).weightUnit === unit) return exercise;
  const switched = { ...exercise, ...NO_WEIGHT_STEP, weightUnit: unit };
  const { weightStep } = resolveSettings(switched, defaults);
  return { ...switched, sets: setsInUnit(exercise.sets, unit, weightStep) };
};

type OfType = { readonly type: OwnExerciseType };

/**
 * The stored sets with only what the type records. A set may hold more once «Убрать» brought it back
 * under another type (decisions/offline.md, "The user decides about a refusal"), and such a form could
 * not be saved.
 */
const recordedSets = ({ type }: OfType, stored: readonly PlannedSet[]): readonly PlannedSet[] =>
  stored.map((set) => {
    const recorded = (field: SetField) => (mayRecord(type, field, set[field]) ? set[field] : null);
    const weight = recorded('weight');
    return {
      id: set.id,
      weight,
      weightUnit: weight === null ? null : set.weightUnit,
      reps: recorded('reps'),
      timeSec: recorded('timeSec'),
      isCustomized: set.isCustomized,
    };
  });

/** What the form edits of the stored sets, given in their order: every weight in the exercise's unit. */
export const openedSets = (
  exercise: ExerciseSettings & OfType,
  stored: readonly PlannedSet[],
  defaults: SettingDefaults,
): readonly PlannedSet[] => {
  const { weightUnit, weightStep } = resolveSettings(exercise, defaults);
  return setsInUnit(recordedSets(exercise, stored), weightUnit, weightStep);
};

/**
 * What a save writes of the form's `sets`; the rest is what `openedSets` was given. The form shows a
 * weight of another unit rounded, which is only how it is read (requirements 3.2 «Единицы»), so a
 * weight that is still the one the form opened with keeps its stored number and unit.
 */
export const savedSets = (
  exercise: ExerciseSettings & OfType,
  stored: readonly PlannedSet[],
  defaults: SettingDefaults,
  sets: readonly PlannedSet[],
): readonly PlannedSet[] => {
  const recorded = recordedSets(exercise, stored);
  const opened = openedSets(exercise, stored, defaults);
  return sets.map((set) => {
    const at = opened.findIndex(({ id }) => id === set.id);
    const [shown, kept] = [opened[at], recorded[at]];
    if (shown === undefined || kept === undefined) return set;
    const isUntouched = set.weight === shown.weight && set.weightUnit === shown.weightUnit;
    return isUntouched ? { ...set, weight: kept.weight, weightUnit: kept.weightUnit } : set;
  });
};

/**
 * Another type: the values go, and the sets stay as many as they are once the user changed how many
 * (`keepsSetCount`); equipment goes with a type that has none, its own name stays.
 */
export const switchType = <E extends WithSets & { readonly type: OwnExerciseType }>(
  exercise: E,
  type: OwnExerciseType,
  keepsSetCount: boolean,
): E => ({
  ...exercise,
  ...(hasEquipment(type) ? {} : NO_EQUIPMENT),
  type,
  sets: emptiedSets(exercise.sets, keepsSetCount ? exercise.sets.length : NEW_SETS_COUNT),
});
