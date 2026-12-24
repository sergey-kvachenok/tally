import {
  CARDIO_FLAG,
  cardioFieldsOf,
  type CardioFlags,
  cardioFlagsOf,
} from '../model/cardio-fields';
import type { WeightUnit } from '../model/constants';
import type { SetValues } from '../model/exercise';
import {
  CARDIO_FIELD,
  type CardioField,
  EQUIPMENT_TYPE,
  EXERCISE_TYPE,
  type ExerciseType,
} from '../model/exercise-constants';
import { ADDED_WEIGHT_MAX, DISTANCE_MAX, WEIGHT_MAX } from '../model/measure-bounds';

// What each exercise records and has (requirements 2.1, 2.3), by its type and, for cardio, by the
// chosen fields: the commands refuse a set or an exercise that has anything else, and the form shows
// only this.

/** What a set may record; a weight and a distance bring their unit. */
export const SET_FIELDS = [
  'weight',
  'distance',
  'timeSec',
  'reps',
] as const satisfies readonly (keyof SetValues)[];
export type SetField = (typeof SET_FIELDS)[number];

type OfType = { readonly type: ExerciseType };
/** What decides what an exercise records. */
export type Recording = OfType & CardioFlags;

/** Of an exercise that has them, these only. */
export const recordingOf = (exercise: Recording): Recording => ({
  type: exercise.type,
  ...cardioFlagsOf(cardioFieldsOf(exercise)),
});

/** What a set of a type records, in the order of its columns; of cardio the chosen fields say it. */
const TYPE_SET_FIELDS: Readonly<
  Record<Exclude<ExerciseType, typeof EXERCISE_TYPE.Cardio>, readonly SetField[]>
> = {
  [EXERCISE_TYPE.WeightReps]: ['weight', 'reps'],
  [EXERCISE_TYPE.Bodyweight]: ['weight', 'reps'],
  [EXERCISE_TYPE.Time]: ['timeSec'],
};
const CARDIO_SET_FIELD: Readonly<Record<CardioField, SetField>> = {
  [CARDIO_FIELD.Distance]: 'distance',
  [CARDIO_FIELD.Time]: 'timeSec',
  [CARDIO_FIELD.Reps]: 'reps',
};

/** What a new cardio exercise records (requirements 2.3 «Новое упражнение без настроек»). */
export const DEFAULT_CARDIO_FIELDS: readonly CardioField[] = [
  CARDIO_FIELD.Distance,
  CARDIO_FIELD.Time,
];

export const isCardio = ({ type }: OfType): boolean => type === EXERCISE_TYPE.Cardio;

/** What a set of the exercise records, in the order of its columns. */
export const setFieldsOf = ({ type, ...flags }: Recording): readonly SetField[] =>
  type === EXERCISE_TYPE.Cardio
    ? cardioFieldsOf(flags).map((field) => CARDIO_SET_FIELD[field])
    : TYPE_SET_FIELDS[type];

/** Whether its sets have a weight, and so the exercise a unit and a weight step. */
export const hasWeight = (exercise: Recording): boolean => setFieldsOf(exercise).includes('weight');
/** Whether its sets have a distance, and so the exercise a unit of it. */
export const hasDistance = (exercise: Recording): boolean =>
  setFieldsOf(exercise).includes('distance');
/** Whether its sets have a time, and so the exercise a set timer. */
export const hasTime = (exercise: Recording): boolean => setFieldsOf(exercise).includes('timeSec');
/** Whether it may be in a group, of either kind (requirements 2.2). */
export const hasGroup = (exercise: OfType): boolean => !isCardio(exercise);
export const hasEquipment = ({ type }: OfType): boolean =>
  Object.values<ExerciseType>(EQUIPMENT_TYPE).includes(type);

/** Whether the weight of its sets is added to the body's own, and so may be below 0. */
export const isWeightAdded = ({ type }: OfType): boolean => type === EXERCISE_TYPE.Bodyweight;

export type Bounds = { readonly least: number; readonly most: number };

/** What the weight of its sets may be in `unit`. */
export const weightBoundsOf = (exercise: OfType, unit: WeightUnit): Bounds =>
  isWeightAdded(exercise)
    ? { least: -ADDED_WEIGHT_MAX[unit], most: ADDED_WEIGHT_MAX[unit] }
    : { least: 0, most: WEIGHT_MAX[unit] };

/** What the number of `set` in `field` may be in its unit; null: it has no unit, or is empty. */
const boundsIn = (exercise: OfType, set: SetValues, field: SetField): Bounds | null => {
  if (field === 'weight' && set.weightUnit !== null) {
    return weightBoundsOf(exercise, set.weightUnit);
  }
  if (field === 'distance' && set.distanceUnit !== null) {
    return { least: 0, most: DISTANCE_MAX[set.distanceUnit] };
  }
  return null;
};

/** Whether a set of the exercise may hold what `set` has in `field`; it may always be empty. */
export const mayRecord = (exercise: Recording, set: SetValues, field: SetField): boolean => {
  const value = set[field];
  if (value === null) return true;
  if (!setFieldsOf(exercise).includes(field)) return false;
  const bounds = boundsIn(exercise, set, field);
  return bounds === null || (value >= bounds.least && value <= bounds.most);
};

/**
 * One more field a cardio exercise records, or one less; null when it is the last one, which stays
 * (requirements 2.1).
 */
export const withToggledCardioField = <E extends CardioFlags>(
  exercise: E,
  field: CardioField,
): E | null => {
  const flag = CARDIO_FLAG[field];
  const isLast = exercise[flag] && cardioFieldsOf(exercise).length === 1;
  return isLast ? null : { ...exercise, [flag]: !exercise[flag] };
};
