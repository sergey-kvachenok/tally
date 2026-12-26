import {
  distanceIn,
  isCardio,
  isWeightAdded,
  type Recording,
  type SetField,
  setFieldsOf,
  weightBoundsOf,
  weightIn,
} from '@tally/shared/exercise';
import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  CARDIO_TIME_STEP_SEC,
  DISTANCE_MAX,
  DISTANCE_STEP,
  type DistanceUnit,
  exerciseSettingsShape,
  REPS_MAX,
  REPS_MIN,
  REPS_STEP,
  SET_TIME_MAX_SEC,
  SET_TIME_MIN_SEC,
  SET_TIME_STEP_SEC,
  type SetNumbers,
  type SetValues,
  setValuesShape,
  WEIGHT_STEP_MAX,
  WEIGHT_STEP_MIN,
  type WeightUnit,
} from '@tally/shared/model';

import { DISTANCE_UNIT_LABEL, WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { NUMBER_KIND } from '@/lib/number-entry/number-kind';
import type { NumberRules } from '@/lib/number-entry/number-rules';

// How the numbers of a planned set and an own weight step are shown and entered (requirements 4.6).

/** The units the numbers are shown in, and the step of a weight in its unit. */
export type SetUnits = {
  readonly weightUnit: WeightUnit;
  readonly weightStep: number;
  readonly distanceUnit: DistanceUnit;
};

/** A set of a list, planned or of a workout. */
export type ListedSet = SetNumbers & { readonly id: string };

export type SetFieldLook = {
  readonly field: SetField;
  /** The name in the open set, and over the column; both may take the `unit`. */
  readonly label: MessageKey;
  readonly column: MessageKey;
  /** The name of its unit; null: it has none. */
  readonly unit: MessageKey | null;
  readonly rules: NumberRules;
  /** The fields of a set that has `value` here. */
  readonly valuesOf: (value: number | null) => Partial<SetValues>;
};

const weightLook = (
  exercise: Recording,
  { weightUnit: unit, weightStep: step }: SetUnits,
): SetFieldLook => {
  const isAdded = isWeightAdded(exercise);
  return {
    field: 'weight',
    label: isAdded ? MESSAGE_KEY.SetAddedWeight : MESSAGE_KEY.SetWeight,
    column: isAdded ? MESSAGE_KEY.SetAddedWeightColumn : MESSAGE_KEY.SetUnitColumn,
    unit: WEIGHT_UNIT_LABEL[unit],
    rules: {
      kind: isAdded ? NUMBER_KIND.Signed : NUMBER_KIND.Decimal,
      step,
      ...weightBoundsOf(exercise, unit),
      schema: setValuesShape.weight,
    },
    valuesOf: (weight) => weightIn(weight, unit),
  };
};

const distanceLook = ({ distanceUnit: unit }: SetUnits): SetFieldLook => ({
  field: 'distance',
  label: MESSAGE_KEY.SetDistance,
  column: MESSAGE_KEY.SetUnitColumn,
  unit: DISTANCE_UNIT_LABEL[unit],
  rules: {
    kind: NUMBER_KIND.Decimal,
    step: DISTANCE_STEP,
    least: 0,
    most: DISTANCE_MAX[unit],
    schema: setValuesShape.distance,
  },
  valuesOf: (distance) => distanceIn(distance, unit),
});

const REPS_LOOK: SetFieldLook = {
  field: 'reps',
  label: MESSAGE_KEY.SetReps,
  column: MESSAGE_KEY.SetRepsColumn,
  unit: null,
  rules: {
    kind: NUMBER_KIND.Whole,
    step: REPS_STEP,
    least: REPS_MIN,
    most: REPS_MAX,
    schema: setValuesShape.reps,
  },
  valuesOf: (reps) => ({ reps }),
};

const timeLook = (exercise: Recording): SetFieldLook => ({
  field: 'timeSec',
  label: MESSAGE_KEY.SetTime,
  column: MESSAGE_KEY.SetTimeColumn,
  unit: null,
  rules: {
    kind: NUMBER_KIND.Time,
    step: isCardio(exercise) ? CARDIO_TIME_STEP_SEC : SET_TIME_STEP_SEC,
    least: SET_TIME_MIN_SEC,
    most: SET_TIME_MAX_SEC,
    schema: setValuesShape.timeSec,
  },
  valuesOf: (timeSec) => ({ timeSec }),
});

/** The numbers of a set of the exercise, in the order of its columns. */
export const setFieldLooks = (exercise: Recording, units: SetUnits): readonly SetFieldLook[] => {
  const looks: Readonly<Record<SetField, SetFieldLook>> = {
    weight: weightLook(exercise, units),
    distance: distanceLook(units),
    reps: REPS_LOOK,
    timeSec: timeLook(exercise),
  };
  return setFieldsOf(exercise).map((field) => looks[field]);
};

/** An own weight step in `unit`, which is only typed. */
export const ownStepRules = (unit: WeightUnit): Omit<NumberRules, 'step'> => ({
  kind: NUMBER_KIND.Decimal,
  least: WEIGHT_STEP_MIN,
  most: WEIGHT_STEP_MAX[unit],
  schema: exerciseSettingsShape.ownWeightStep,
});
