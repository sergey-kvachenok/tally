import type { WeightUnit } from '../model/constants';
import type { ExerciseSettings, OwnExerciseType, PlannedSet } from '../model/exercise';
import {
  NO_EQUIPMENT,
  NO_WEIGHT_STEP,
  resolveSettings,
  type SettingDefaults,
} from './exercise-settings';
import { hasEquipment, mayRecord, type SetField } from './exercise-type';
import { emptiedSets, setsInUnit, weightIn } from './set-editor';

// The changes of an exercise that reach both its settings and its sets (requirements 4.6).

type WithSets = ExerciseSettings & { readonly sets: readonly PlannedSet[] };

/** «Новое упражнение без настроек» has one set (requirements 2.3). */
const NEW_SETS_COUNT = 1;

/**
 * The unit is chosen. In another one than now the steps go, and every weight is read in it, rounded
 * to the step the exercise now has.
 */
export const switchWeightUnit = <E extends WithSets>(
  exercise: E,
  unit: WeightUnit,
  defaults: SettingDefaults,
): E => {
  const isAnother = resolveSettings(exercise, defaults).weightUnit !== unit;
  const switched = { ...exercise, ...(isAnother ? NO_WEIGHT_STEP : {}), weightUnit: unit };
  const { weightStep } = resolveSettings(switched, defaults);
  return { ...switched, sets: setsInUnit(exercise.sets, unit, weightStep) };
};

/**
 * What the form edits of the stored sets, given in their order: every weight in the exercise's unit, and
 * only what the type records. A set may hold more once «Убрать» brought it back under another type
 * (decisions/offline.md, "The user decides about a refusal"), and such a form could not be saved.
 */
export const openedSets = (
  exercise: ExerciseSettings & { readonly type: OwnExerciseType },
  stored: readonly PlannedSet[],
  defaults: SettingDefaults,
): readonly PlannedSet[] => {
  const { weightUnit, weightStep } = resolveSettings(exercise, defaults);
  const sets = stored.map((set): PlannedSet => {
    const recorded = (field: SetField) =>
      mayRecord(exercise.type, field, set[field]) ? set[field] : null;
    return {
      id: set.id,
      ...weightIn(recorded('weight'), set.weightUnit ?? weightUnit),
      reps: recorded('reps'),
      timeSec: recorded('timeSec'),
      isCustomized: set.isCustomized,
    };
  });
  return setsInUnit(sets, weightUnit, weightStep);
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
