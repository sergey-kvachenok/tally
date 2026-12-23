import { z } from 'zod';

import { mayRecord, SET_FIELDS, setFieldsOf } from '../../exercise/exercise-type';
import { foreignFields } from '../../exercise/recorded-form';
import { WEIGHT_STEPS } from '../../exercise/weight-step';
import {
  editedExerciseSchema,
  EXERCISE_SETTINGS_RULES,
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

const formSchema = z.strictObject({
  ...editedExerciseSchema.shape,
  /** In the order of the list: a set's place is its place here. */
  sets: z
    .array(z.strictObject(plannedSetShape).superRefine(keepsRowRules(PLANNED_SET_RULES)))
    .min(1)
    .max(EXERCISE_SETS_MAX),
});
type ExerciseForm = z.infer<typeof formSchema>;
type Refine = (form: ExerciseForm, context: z.RefinementCtx) => void;

/** The settings hold only what the exercise has and the steps that are offered; it records something. */
const keepsSettings: Refine = (form, context) => {
  const issue = (field: keyof ExerciseForm, message: string): void => {
    context.addIssue({ code: 'custom', path: [field], message });
  };
  for (const field of foreignFields(form)) issue(field, WRONG_FORM_MESSAGE.ValueOfType);
  if (setFieldsOf(form).length === 0) issue('type', WRONG_FORM_MESSAGE.NothingRecorded);
  const { weightStep, ownWeightStep, weightStepUnit } = form;
  if (weightStepUnit === null) return;
  if (weightStep !== null && !WEIGHT_STEPS[weightStepUnit].includes(weightStep)) {
    issue('weightStep', WRONG_FORM_MESSAGE.StepNotOffered);
  }
  if (ownWeightStep !== null && ownWeightStep > WEIGHT_STEP_MAX[weightStepUnit]) {
    issue('ownWeightStep', WRONG_FORM_MESSAGE.StepTooLarge);
  }
};

/** Each set records only what the exercise does (requirements 2.1), and is there once. */
const keepsSets: Refine = ({ sets, ...exercise }, context) => {
  const ids = new Set<string>();
  for (const [at, set] of sets.entries()) {
    const issue = (field: string, message: string): void => {
      context.addIssue({ code: 'custom', path: ['sets', at, field], message });
    };
    for (const field of SET_FIELDS) {
      if (!mayRecord(exercise, set, field)) issue(field, WRONG_FORM_MESSAGE.ValueOfType);
    }
    if (ids.has(set.id)) issue('id', WRONG_FORM_MESSAGE.RepeatedSet);
    ids.add(set.id);
  }
};

/**
 * CreateExercise and SaveExercise: the whole form of an own exercise with its sets (requirements
 * 4.6, 4.7), one gesture.
 */
export const exerciseFormPayloadSchema = formSchema
  .superRefine(keepsRowRules(EXERCISE_SETTINGS_RULES))
  .superRefine(keepsSettings)
  .superRefine(keepsSets);
