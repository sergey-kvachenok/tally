import type { WorkoutSet } from '../../model/set';

/** The values LogSet writes, read back from a row (for UnlogSet / LogSet inverses). */
export const logValuesOf = (set: WorkoutSet) => ({
  weightKg: set.weightKg,
  reps: set.reps,
  seconds: set.seconds,
  distanceM: set.distanceM,
  rpe: set.rpe,
  inputUnit: set.inputUnit,
  inputValue: set.inputValue,
  plannedRestSec: set.plannedRestSec,
  actualRestSec: set.actualRestSec,
});
