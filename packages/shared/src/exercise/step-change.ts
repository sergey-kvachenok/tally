import { z } from 'zod';

import type { WeightUnit } from '../model/constants';
import { weightStepSchema } from '../model/exercise';
import { isOfferedStep, isOwnStepWithin } from './weight-step';

// A choice in the row «Шаг веса» (requirements 4.6, 5.2), the same in the form of an exercise and in a
// workout, in the unit the weights are shown in.

export const stepChangeSchema = z.union([
  z.strictObject({ weightStep: weightStepSchema, usesOwnWeightStep: z.literal(false) }),
  z.strictObject({ ownWeightStep: weightStepSchema, usesOwnWeightStep: z.literal(true) }),
  z.strictObject({ ownWeightStep: z.null(), usesOwnWeightStep: z.literal(false) }),
]);
export type StepChange = z.infer<typeof stepChangeSchema>;

/** One of the offered steps is chosen; the own one stays to choose. */
export const chosenStep = (step: number): StepChange => ({
  weightStep: step,
  usesOwnWeightStep: false,
});

/** The own step is chosen: a new one, or the one that is there. */
export const chosenOwnStep = (step: number): StepChange => ({
  ownWeightStep: step,
  usesOwnWeightStep: true,
});

/** The own step is emptied: there is none to offer, and the other one applies. */
export const NO_OWN_STEP: StepChange = { ownWeightStep: null, usesOwnWeightStep: false };

/** Whether the choice is one the row gives in `unit`. */
export const mayStepBy = (change: StepChange, unit: WeightUnit): boolean => {
  if ('weightStep' in change) return isOfferedStep(change.weightStep, unit);
  return change.ownWeightStep === null || isOwnStepWithin(change.ownWeightStep, unit);
};
