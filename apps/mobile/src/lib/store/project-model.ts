import type { ReadModel } from '@tally/shared/commands';
import type { WorkoutExercise, WorkoutSet } from '@tally/shared/model';

import type { WorkoutProjection } from './app-state';
import { reuseList, reuseRow } from './stable-rows';

const NO_CARDS: readonly WorkoutExercise[] = [];

const projectSets = (
  model: ReadModel,
  cards: readonly WorkoutExercise[],
  previous: WorkoutProjection['setsByCard'],
): WorkoutProjection['setsByCard'] => {
  const next: Record<string, readonly WorkoutSet[]> = {};
  for (const card of cards) {
    next[card.id] = reuseList(previous[card.id] ?? [], model.getSetsOfExercise(card.id));
  }
  const ids = Object.keys(next);
  const unchanged =
    ids.length === Object.keys(previous).length && ids.every((id) => next[id] === previous[id]);
  return unchanged ? previous : next;
};

/** The screens' view of the model, sharing every unchanged object with `previous`. */
export const projectModel = (model: ReadModel, previous: WorkoutProjection): WorkoutProjection => {
  const workout = reuseRow(previous.workout, model.getActiveWorkout(model.userId));
  const exercises =
    workout === null
      ? NO_CARDS
      : reuseList(previous.exercises, model.getExercisesOfWorkout(workout.id));
  return {
    workout,
    exercises,
    setsByCard: projectSets(model, exercises, previous.setsByCard),
    draft: reuseRow(previous.draft, workout === null ? null : model.getWorkoutDraft(workout.id)),
    settings: reuseRow(previous.settings, model.getSettings(model.userId)),
  };
};
