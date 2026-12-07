import type { COMMAND_KIND, PayloadOf } from '@tally/shared/commands';
import {
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
  type WeightUnit,
  type WorkoutSet,
} from '@tally/shared/model';

/** A set row as card commands carry it. */
export type CardSet = PayloadOf<typeof COMMAND_KIND.AddExercise>['sets'][number];

// Pending rows a card command creates ("+ set", a new or replacing card): no values, no plan
// (placeholders come from history); the type is automatic until the user or a template says.

/** One pending set row; ids come from dispatch's newId. */
export const pendingCardSet = (id: string, setNo: number, unit: WeightUnit): CardSet => ({
  id,
  setNo,
  roundNo: null,
  setType: SET_TYPE.Work,
  typeSource: SET_TYPE_SOURCE.Auto,
  status: SET_STATUS.Pending,
  weightKg: null,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: unit,
  inputValue: null,
  plannedWeightKg: null,
  plannedReps: null,
  plannedSeconds: null,
  startedAt: null,
  doneAt: null,
  plannedRestSec: null,
  actualRestSec: null,
});

/** `count` pending rows numbered from 1. */
export const pendingCardSets = (
  newId: () => string,
  count: number,
  unit: WeightUnit,
): readonly CardSet[] =>
  Array.from({ length: count }, (_, i) => pendingCardSet(newId(), i + 1, unit));

/** The number the next row of a card takes. */
export const nextSetNo = (sets: readonly WorkoutSet[] | undefined): number =>
  Math.max(0, ...(sets ?? []).map((set) => set.setNo)) + 1;
