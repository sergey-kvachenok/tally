import type { WorkoutSet } from '../../model/set';
import { setEditableShape } from '../payloads/fields';

type LogValues = Pick<
  WorkoutSet,
  | 'weightKg'
  | 'reps'
  | 'seconds'
  | 'distanceM'
  | 'rpe'
  | 'inputUnit'
  | 'inputValue'
  | 'plannedRestSec'
  | 'actualRestSec'
>;

/** The values LogSet writes, read from a row or a LogSet payload (UnlogSet / LogSet inverses). */
export const logValuesOf = (set: LogValues): LogValues => ({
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

/** The set fields an EditSet payload names (and only those). */
export const editedFieldsOf = (payload: object): Partial<LogValues> =>
  Object.fromEntries(
    Object.entries(payload).filter(([key]) => (setEditableKeys as readonly string[]).includes(key)),
  );

const setEditableKeys = Object.keys(setEditableShape);
