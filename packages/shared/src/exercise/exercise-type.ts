import type { WeightUnit } from '../model/constants';
import type { OwnExerciseType, SetValues } from '../model/exercise';
import { EQUIPMENT_TYPE, EXERCISE_TYPE } from '../model/exercise-constants';
import { ADDED_WEIGHT_MAX, WEIGHT_MAX } from '../model/measure-bounds';

// What each type records and has (requirements 2.1, 2.3): the commands refuse a set or an exercise
// that has anything else, and the form shows only this.

/** What a set may record; a weight brings its unit. */
export const SET_FIELDS = [
  'weight',
  'reps',
  'timeSec',
] as const satisfies readonly (keyof SetValues)[];
export type SetField = (typeof SET_FIELDS)[number];

type TypeRules = {
  /** What a set records, in the order of its columns. */
  readonly setFields: readonly SetField[];
  /** Its weight is added to the body's own, and may be below 0. */
  readonly isWeightAdded: boolean;
};

const EXERCISE_TYPE_RULES: Readonly<Record<OwnExerciseType, TypeRules>> = {
  [EXERCISE_TYPE.WeightReps]: {
    setFields: ['weight', 'reps'],
    isWeightAdded: false,
  },
  [EXERCISE_TYPE.Bodyweight]: {
    setFields: ['weight', 'reps'],
    isWeightAdded: true,
  },
  [EXERCISE_TYPE.Time]: { setFields: ['timeSec'], isWeightAdded: false },
};

/** What a set of the type records, in the order of its columns. */
export const setFieldsOf = (type: OwnExerciseType): readonly SetField[] =>
  EXERCISE_TYPE_RULES[type].setFields;

/** Whether the weight of a set of the type is added to the body's own. */
export const isWeightAdded = (type: OwnExerciseType): boolean =>
  EXERCISE_TYPE_RULES[type].isWeightAdded;

export type Bounds = { readonly least: number; readonly most: number };

/** What the weight of a set of the type may be in `unit`. */
export const weightBoundsOf = (type: OwnExerciseType, unit: WeightUnit): Bounds =>
  isWeightAdded(type)
    ? { least: -ADDED_WEIGHT_MAX[unit], most: ADDED_WEIGHT_MAX[unit] }
    : { least: 0, most: WEIGHT_MAX[unit] };

/** Whether the sets of the type have a weight, and so the exercise a unit and a weight step. */
export const hasWeight = (type: OwnExerciseType): boolean => setFieldsOf(type).includes('weight');

const isWithin = (value: number, { least, most }: Bounds): boolean =>
  value >= least && value <= most;

/** Whether a set of the type may hold what `set` has in `field`; it may always be empty. */
export const mayRecord = (type: OwnExerciseType, set: SetValues, field: SetField): boolean => {
  const value = set[field];
  if (value === null) return true;
  if (!setFieldsOf(type).includes(field)) return false;
  return (
    field !== 'weight' ||
    set.weightUnit === null ||
    isWithin(value, weightBoundsOf(type, set.weightUnit))
  );
};

export const hasEquipment = (type: OwnExerciseType): boolean =>
  Object.values<OwnExerciseType>(EQUIPMENT_TYPE).includes(type);
