import type { Note, WorkoutExercise, WorkoutSet } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';

import type { WorkoutProjection } from './app-state';
import { projectExerciseInfo } from './project-exercises';
import { reuseList, reuseRow } from './stable-rows';

const NO_CARDS: readonly WorkoutExercise[] = [];
const NO_NOTES: readonly Note[] = [];

const projectSets = (
  model: PhoneReadModel,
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
export const projectModel = (
  model: PhoneReadModel,
  previous: WorkoutProjection,
): WorkoutProjection => {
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
    notes:
      workout === null ? NO_NOTES : reuseList(previous.notes, model.getNotesOfWorkout(workout.id)),
    exerciseInfo: projectExerciseInfo(model, exercises, previous.exerciseInfo),
  };
};
