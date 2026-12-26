import { isRunning, type Workout } from '../../model/workout';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

export type Found<T> = ({ readonly ok: true } & T) | ApplyRefusal;

/** The workout, refused unless it runs: a gesture of a workout changes no other. */
export const runningWorkoutOf = (
  model: ReadModel,
  id: string,
): Found<{ readonly workout: Workout }> => {
  const workout = model.getWorkout(id);
  if (workout === null) return refuse(REFUSAL_REASON.WorkoutNotFound);
  return isRunning(workout) ? { ok: true, workout } : refuse(REFUSAL_REASON.WorkoutFinished);
};
