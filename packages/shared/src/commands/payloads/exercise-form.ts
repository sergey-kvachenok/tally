import { z } from 'zod';

import { EXERCISE_TYPE_RULES, SET_FIELDS } from '../../exercise/exercise-type';
import { WEIGHT_STEPS } from '../../exercise/weight-step';
import {
  EXERCISE_SETTINGS_RULES,
  exerciseSchema,
  PLANNED_SET_RULES,
  plannedSetShape,
} from '../../model/exercise';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { keepsRowRules } from '../../model/table-shape/row-rules';

const WRONG_FORM_MESSAGE = {
  EquipmentOfType: 'equipment_of_another_type',
  StepNotOffered: 'weight_step_not_offered',
  ValueOfType: 'value_of_another_type',
  WeightTooLow: 'weight_too_low',
  RepeatedSet: 'repeated_set',
} as const;

const formSchema = z.strictObject({
  ...exerciseSchema.omit({ userId: true, workoutCount: true }).shape,
  /** In the order of the list: a set's place is its place here. */
  sets: z
    .array(z.strictObject(plannedSetShape).superRefine(keepsRowRules(PLANNED_SET_RULES)))
    .min(1)
    .max(EXERCISE_SETS_MAX),
});
type ExerciseForm = z.infer<typeof formSchema>;
type Refine = (form: ExerciseForm, context: z.RefinementCtx) => void;

/** The settings hold only what the type has and the steps that are offered. */
const keepsSettings: Refine = (form, context) => {
  const issue = (field: keyof ExerciseForm, message: string): void => {
    context.addIssue({ code: 'custom', path: [field], message });
  };
  if (
    !EXERCISE_TYPE_RULES[form.type].hasEquipment &&
    (form.equipment !== null || form.usesOwnEquipment)
  ) {
    issue('equipment', WRONG_FORM_MESSAGE.EquipmentOfType);
  }
  const { weightStep, weightStepUnit } = form;
  if (
    weightStep !== null &&
    weightStepUnit !== null &&
    !WEIGHT_STEPS[weightStepUnit].includes(weightStep)
  ) {
    issue('weightStep', WRONG_FORM_MESSAGE.StepNotOffered);
  }
};

/** Each set records only what the type does (requirements 2.1), and is there once. */
const keepsSets: Refine = ({ type, sets }, context) => {
  const { setFields, leastWeight } = EXERCISE_TYPE_RULES[type];
  const ids = new Set<string>();
  for (const [at, set] of sets.entries()) {
    const issue = (field: string, message: string): void => {
      context.addIssue({ code: 'custom', path: ['sets', at, field], message });
    };
    for (const field of SET_FIELDS) {
      if (set[field] !== null && !setFields.includes(field)) {
        issue(field, WRONG_FORM_MESSAGE.ValueOfType);
      }
    }
    if (set.weight !== null && set.weight < leastWeight) {
      issue('weight', WRONG_FORM_MESSAGE.WeightTooLow);
    }
    if (ids.has(set.id)) issue('id', WRONG_FORM_MESSAGE.RepeatedSet);
    ids.add(set.id);
  }
};

/**
 * CreateExercise and SaveExercise: the whole form of an own exercise with its sets (requirements
 * 4.6, 4.7), one gesture. The account and the number of workouts are not the form's.
 */
export const exerciseFormPayloadSchema = formSchema
  .superRefine(keepsRowRules(EXERCISE_SETTINGS_RULES))
  .superRefine(keepsSettings)
  .superRefine(keepsSets);
