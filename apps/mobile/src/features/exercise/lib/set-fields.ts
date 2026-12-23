import { isWeightAdded, type SetField, setFieldsOf, weightBoundsOf } from '@tally/shared/exercise';
import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  exerciseSettingsShape,
  type OwnExerciseType,
  REPS_MAX,
  REPS_MIN,
  REPS_STEP,
  SET_TIME_MAX_SEC,
  SET_TIME_MIN_SEC,
  SET_TIME_STEP_SEC,
  setValuesShape,
  WEIGHT_STEP_MAX,
  WEIGHT_STEP_MIN,
  type WeightUnit,
} from '@tally/shared/model';

import { NUMBER_KIND } from '@/lib/number-entry/number-kind';
import type { NumberRules } from '@/lib/number-entry/number-rules';

// How the numbers of a planned set and an own weight step are shown and entered (requirements 4.6).

/** The unit of the weights, and their step in it. */
type WeightReading = { readonly unit: WeightUnit; readonly step: number };

export type SetFieldLook = {
  readonly field: SetField;
  /** The name in the open set, and over the column; both take the `unit`. */
  readonly label: MessageKey;
  readonly column: MessageKey;
  readonly rules: NumberRules;
};

const weightLook = (type: OwnExerciseType, { unit, step }: WeightReading): SetFieldLook => {
  const isAdded = isWeightAdded(type);
  return {
    field: 'weight',
    label: isAdded ? MESSAGE_KEY.SetAddedWeight : MESSAGE_KEY.SetWeight,
    column: isAdded ? MESSAGE_KEY.SetAddedWeightColumn : MESSAGE_KEY.SetWeightColumn,
    rules: {
      kind: isAdded ? NUMBER_KIND.Signed : NUMBER_KIND.Decimal,
      step,
      ...weightBoundsOf(type, unit),
      schema: setValuesShape.weight,
    },
  };
};

const REPS_LOOK: SetFieldLook = {
  field: 'reps',
  label: MESSAGE_KEY.SetReps,
  column: MESSAGE_KEY.SetRepsColumn,
  rules: {
    kind: NUMBER_KIND.Whole,
    step: REPS_STEP,
    least: REPS_MIN,
    most: REPS_MAX,
    schema: setValuesShape.reps,
  },
};

const TIME_LOOK: SetFieldLook = {
  field: 'timeSec',
  label: MESSAGE_KEY.SetTime,
  column: MESSAGE_KEY.SetTimeColumn,
  rules: {
    kind: NUMBER_KIND.Time,
    step: SET_TIME_STEP_SEC,
    least: SET_TIME_MIN_SEC,
    most: SET_TIME_MAX_SEC,
    schema: setValuesShape.timeSec,
  },
};

/** The numbers of a set of the type, in the order of its columns. */
export const setFieldLooks = (
  type: OwnExerciseType,
  weight: WeightReading,
): readonly SetFieldLook[] => {
  const looks: Readonly<Record<SetField, SetFieldLook>> = {
    weight: weightLook(type, weight),
    reps: REPS_LOOK,
    timeSec: TIME_LOOK,
  };
  return setFieldsOf(type).map((field) => looks[field]);
};

/** An own weight step in `unit`, which is only typed. */
export const ownStepRules = (unit: WeightUnit): Omit<NumberRules, 'step'> => ({
  kind: NUMBER_KIND.Decimal,
  least: WEIGHT_STEP_MIN,
  most: WEIGHT_STEP_MAX[unit],
  schema: exerciseSettingsShape.ownWeightStep,
});
