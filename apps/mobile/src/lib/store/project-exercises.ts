import { exerciseNameOf } from '@tally/shared/commands';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { ExerciseInfo } from './app-state';
import { reuseList, reuseRow } from './stable-rows';

const sameName = (a: ExerciseInfo['name'], b: ExerciseInfo['name']): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * A card exercise's info. Last time's sets are read from the database only when `previous`
 * has none (first time in this workout); a library edit refreshes the row and the name only.
 */
export const exerciseInfoOf = (
  model: PhoneReadModel,
  exerciseId: string,
  workoutId: string,
  previous: ExerciseInfo | undefined,
  /** History changed (a workout finished, reopened, edited elsewhere): read last time again. */
  reloadHistory = false,
): ExerciseInfo | null => {
  const row = model.getExercise(exerciseId);
  const live = row?.mergedInto ? (model.getExercise(row.mergedInto) ?? row) : row;
  if (live == null) return null;
  const name = exerciseNameOf(model, exerciseId);
  const next: ExerciseInfo = {
    exercise: reuseRow(previous?.exercise, live) ?? live,
    name: previous !== undefined && sameName(previous.name, name) ? previous.name : name,
    previousSets:
      previous !== undefined && !reloadHistory
        ? previous.previousSets
        : reuseList(previous?.previousSets ?? [], model.getPreviousSets(exerciseId, workoutId)),
  };
  return reuseRow(previous, next);
};
