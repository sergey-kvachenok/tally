import type { OwnExerciseType, SetValues } from '../model/exercise';
import { EQUIPMENT_TYPE, EXERCISE_TYPE, WEIGHT_MAX } from '../model/exercise-constants';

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
  /** The least weight of a set: an added weight may be below 0. */
  readonly leastWeight: number;
};

const EXERCISE_TYPE_RULES: Readonly<Record<OwnExerciseType, TypeRules>> = {
  [EXERCISE_TYPE.WeightReps]: {
    setFields: ['weight', 'reps'],
    leastWeight: 0,
  },
  [EXERCISE_TYPE.Bodyweight]: {
    setFields: ['weight', 'reps'],
    leastWeight: -WEIGHT_MAX,
  },
  [EXERCISE_TYPE.Time]: { setFields: ['timeSec'], leastWeight: 0 },
};

/** What a set of the type records, in the order of its columns. */
export const setFieldsOf = (type: OwnExerciseType): readonly SetField[] =>
  EXERCISE_TYPE_RULES[type].setFields;

/** The least weight of a set of the type. */
export const leastWeightOf = (type: OwnExerciseType): number =>
  EXERCISE_TYPE_RULES[type].leastWeight;

/** Whether the sets of the type have a weight, and so the exercise a unit and a weight step. */
export const hasWeight = (type: OwnExerciseType): boolean => setFieldsOf(type).includes('weight');

/** Whether a set of the type may hold `value` in `field`; it may always be empty. */
export const mayRecord = (
  type: OwnExerciseType,
  field: SetField,
  value: SetValues[SetField],
): boolean => {
  const { setFields, leastWeight } = EXERCISE_TYPE_RULES[type];
  return (
    value === null || (setFields.includes(field) && (field !== 'weight' || value >= leastWeight))
  );
};

export const hasEquipment = (type: OwnExerciseType): boolean =>
  Object.values<OwnExerciseType>(EQUIPMENT_TYPE).includes(type);
