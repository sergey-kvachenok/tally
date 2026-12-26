import { cardioFieldsOf, cardioFlagsOf } from '../model/cardio-fields';
import type { DistanceUnit, WeightUnit } from '../model/constants';
import {
  type ExerciseSettings,
  type PlannedSet,
  plannedSetOf,
  type SetValues,
} from '../model/exercise';
import {
  type CardioField,
  DISTANCE_PRECISION,
  type ExerciseType,
} from '../model/exercise-constants';
import { DISTANCE_MAX } from '../model/measure-bounds';
import {
  NO_WEIGHT_STEP,
  type ResolvedSettings,
  resolveSettings,
  type SettingDefaults,
} from './exercise-settings';
import { DEFAULT_CARDIO_FIELDS, isCardio, SET_FIELDS, weightBoundsOf } from './exercise-type';
import { withEquipmentOfType } from './exercise-parts';
import { allowedSets } from './recorded-form';
import { emptiedSets, newSet, setsRead } from './set-editor';

// The changes of an exercise that reach both its settings and its sets (requirements 4.6).

type OfType = { readonly type: ExerciseType };
type WithSets = ExerciseSettings & OfType & { readonly sets: readonly PlannedSet[] };

/** «Новое упражнение без настроек» has one set (requirements 2.3). */
const NEW_SETS_COUNT = 1;

/** The sets a new exercise begins with. */
export const newExerciseSets = (newId: () => string): readonly PlannedSet[] =>
  Array.from({ length: NEW_SETS_COUNT }, () => newSet(newId()));

/** Whether the sets are what an exercise nobody gave any has: as many, and nothing entered. */
export const areNewSets = (sets: readonly PlannedSet[]): boolean =>
  sets.length === NEW_SETS_COUNT &&
  sets.every((set) => SET_FIELDS.every((field) => set[field] === null));

/** How an exercise shows its numbers: its units, and the step in use. */
type ShownIn = Pick<ResolvedSettings, 'weightUnit' | 'weightStep' | 'distanceUnit'>;

/**
 * The sets read as an exercise of the type shows them and within its bounds: a weight by its step, a
 * distance by DISTANCE_PRECISION.
 */
export const setsShown = <S extends SetValues>(
  ofType: OfType,
  sets: readonly S[],
  { weightUnit, weightStep, distanceUnit }: ShownIn,
): readonly S[] => {
  const { most } = weightBoundsOf(ofType, weightUnit);
  return setsRead(sets, {
    weight: { unit: weightUnit, step: weightStep, most },
    distance: { unit: distanceUnit, step: DISTANCE_PRECISION, most: DISTANCE_MAX[distanceUnit] },
  });
};

const readSets = <S extends SetValues>(
  exercise: ExerciseSettings & OfType,
  sets: readonly S[],
  defaults: SettingDefaults,
): readonly S[] => setsShown(exercise, sets, resolveSettings(exercise, defaults));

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
  return { ...switched, sets: readSets(switched, exercise.sets, defaults) };
};

/** Another unit of the distance is chosen: every distance is read in it; as with a weight's. */
export const switchDistanceUnit = <E extends WithSets>(
  exercise: E,
  unit: DistanceUnit,
  defaults: SettingDefaults,
): E => {
  if (resolveSettings(exercise, defaults).distanceUnit === unit) return exercise;
  const switched = { ...exercise, distanceUnit: unit };
  return { ...switched, sets: readSets(switched, exercise.sets, defaults) };
};

/** The sets of the library in the exercise's units, and only what it may hold. */
export const setsAsRecorded = <S extends SetValues>(
  exercise: ExerciseSettings & OfType,
  stored: readonly S[],
  defaults: SettingDefaults,
): readonly S[] => readSets(exercise, allowedSets(exercise, stored), defaults);

/**
 * What the form edits of the stored sets, given in their order: the numbers in the exercise's units,
 * and only what it may hold. The tables take a set that holds more, of another type
 * (`PLANNED_SET_RULES`), and a form opened with it could not be saved.
 */
export const openedSets = (
  exercise: ExerciseSettings & OfType,
  stored: readonly PlannedSet[],
  defaults: SettingDefaults,
): readonly PlannedSet[] => setsAsRecorded(exercise, stored.map(plannedSetOf), defaults);

type Versions = {
  readonly now: PlannedSet;
  /** As the form opened with it, and as it is stored. */
  readonly shown: PlannedSet;
  readonly kept: PlannedSet;
};

/** The stored fields of a set when they are still as the form showed them, else the changed ones. */
const keptWhileUntouched = <F extends keyof SetValues>(
  { now, shown, kept }: Versions,
  ...fields: readonly F[]
): Pick<SetValues, F> => (fields.every((field) => now[field] === shown[field]) ? kept : now);

/**
 * What a save writes of the sets of `form`; the rest is what `openedSets` was given. The form shows a
 * number of another unit converted, which is only how it is read (requirements 3.2 «Единицы»), so a
 * weight or a distance that is still the one the form opened with keeps its stored number and unit.
 * Under another type than the form opened with every number was entered anew, and means another thing.
 */
export const savedSets = (
  exercise: ExerciseSettings & OfType,
  stored: readonly PlannedSet[],
  defaults: SettingDefaults,
  form: OfType & { readonly sets: readonly PlannedSet[] },
): readonly PlannedSet[] => {
  if (form.type !== exercise.type) return form.sets;
  const allowed = allowedSets(exercise, stored);
  const opened = openedSets(exercise, stored, defaults);
  return form.sets.map((now) => {
    const at = opened.findIndex(({ id }) => id === now.id);
    const [shown, kept] = [opened[at], allowed[at]];
    if (shown === undefined || kept === undefined) return now;
    const versions = { now, shown, kept };
    const { weight, weightUnit } = keptWhileUntouched(versions, 'weight', 'weightUnit');
    const { distance, distanceUnit } = keptWhileUntouched(versions, 'distance', 'distanceUnit');
    return { ...now, weight, weightUnit, distance, distanceUnit };
  });
};

/**
 * Another type: the values go, and the sets stay as many as they are once the user changed how many
 * (`keepsSetCount`); equipment goes with a type that has none, its own name stays. Cardio records what
 * was chosen for it, and at first `cardioFields`.
 */
export const switchType = <E extends WithSets>(
  exercise: E,
  type: ExerciseType,
  keepsSetCount: boolean,
  cardioFields: readonly CardioField[] = DEFAULT_CARDIO_FIELDS,
): E => ({
  ...withEquipmentOfType({ ...exercise, type }),
  ...(isCardio({ type }) && cardioFieldsOf(exercise).length === 0
    ? cardioFlagsOf(cardioFields)
    : {}),
  sets: emptiedSets(exercise.sets, keepsSetCount ? exercise.sets.length : NEW_SETS_COUNT),
});
