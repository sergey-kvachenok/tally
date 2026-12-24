import { z } from 'zod';

import { mayRecord, SET_FIELDS, setFieldsOf } from '../../exercise/exercise-type';
import { foreignFields } from '../../exercise/recorded-form';
import { WEIGHT_STEPS } from '../../exercise/weight-step';
import {
  editedExerciseSchema,
  EXERCISE_RULES,
  type ExerciseSettings,
  PLANNED_SET_RULES,
  plannedSetShape,
} from '../../model/exercise';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { WEIGHT_STEP_MAX } from '../../model/measure-bounds';
import { keepsRowRules } from '../../model/table-shape/row-rules';

const WRONG_FORM_MESSAGE = {
  NothingRecorded: 'nothing_recorded',
  StepNotOffered: 'weight_step_not_offered',
  StepTooLarge: 'weight_step_too_large',
  ValueOfType: 'value_of_another_type',
  RepeatedSet: 'repeated_set',
} as const;

/** Refuses a list that names one set twice. */
export const hasNoRepeatedSet = (
  sets: readonly { readonly id: string }[],
  context: z.RefinementCtx,
): void => {
  const ids = new Set<string>();
  for (const [at, { id }] of sets.entries()) {
    if (ids.has(id)) {
      const message = WRONG_FORM_MESSAGE.RepeatedSet;
      context.addIssue({ code: 'custom', path: [at, 'id'], message });
    }
    ids.add(id);
  }
};

/** The sets of a form, in the order of the list: a set's place is its place here. */
export const formSetsSchema = z
  .array(z.strictObject(plannedSetShape).superRefine(keepsRowRules(PLANNED_SET_RULES)))
  .max(EXERCISE_SETS_MAX)
  .superRefine(hasNoRepeatedSet);

const formSchema = z.strictObject({
  ...editedExerciseSchema.shape,
  sets: formSetsSchema.min(1),
});
type ExerciseForm = z.infer<typeof formSchema>;
type Refine = (form: ExerciseForm, context: z.RefinementCtx) => void;

/** The settings hold only what the exercise has, and it records something. */
const keepsType: Refine = (form, context) => {
  const issue = (field: keyof ExerciseForm, message: string): void => {
    context.addIssue({ code: 'custom', path: [field], message });
  };
  for (const field of foreignFields(form)) issue(field, WRONG_FORM_MESSAGE.ValueOfType);
  if (setFieldsOf(form).length === 0) issue('type', WRONG_FORM_MESSAGE.NothingRecorded);
};

/** The chosen step is one of the offered ones, the own one within its bound. */
export const keepsSteps = (
  { weightStep, ownWeightStep, weightStepUnit }: ExerciseSettings,
  context: z.RefinementCtx,
): void => {
  if (weightStepUnit === null) return;
  const issue = (field: keyof ExerciseSettings, message: string): void => {
    context.addIssue({ code: 'custom', path: [field], message });
  };
  if (weightStep !== null && !WEIGHT_STEPS[weightStepUnit].includes(weightStep)) {
    issue('weightStep', WRONG_FORM_MESSAGE.StepNotOffered);
  }
  if (ownWeightStep !== null && ownWeightStep > WEIGHT_STEP_MAX[weightStepUnit]) {
    issue('ownWeightStep', WRONG_FORM_MESSAGE.StepTooLarge);
  }
};

/** Each set records only what the exercise does (requirements 2.1). */
const keepsSets: Refine = ({ sets, ...exercise }, context) => {
  for (const [at, set] of sets.entries()) {
    const issue = (field: string, message: string): void => {
      context.addIssue({ code: 'custom', path: ['sets', at, field], message });
    };
    for (const field of SET_FIELDS) {
      if (!mayRecord(exercise, set, field)) issue(field, WRONG_FORM_MESSAGE.ValueOfType);
    }
  }
};

/**
 * CreateExercise and SaveExercise: the whole form of an own exercise with its sets (requirements
 * 4.6, 4.7), one gesture.
 */
export const exerciseFormPayloadSchema = formSchema
  .superRefine(keepsRowRules(EXERCISE_RULES))
  .superRefine(keepsType)
  .superRefine(keepsSteps)
  .superRefine(keepsSets);
