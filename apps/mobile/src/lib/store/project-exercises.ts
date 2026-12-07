import { exerciseNameOf } from '@tally/shared/commands';
import type { WorkoutExercise } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { ExerciseInfo, WorkoutProjection } from './app-state';
import { reuseList, reuseRow } from './stable-rows';

type InfoMap = WorkoutProjection['exerciseInfo'];

const sameName = (a: ExerciseInfo['name'], b: ExerciseInfo['name']): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const infoOf = (
  model: PhoneReadModel,
  exerciseId: string,
  workoutId: string,
  previous: ExerciseInfo | undefined,
): ExerciseInfo | null => {
  const row = model.getExercise(exerciseId);
  const live = row?.mergedInto ? (model.getExercise(row.mergedInto) ?? row) : row;
  if (live == null) return null;
  const name = exerciseNameOf(model, exerciseId);
  const next: ExerciseInfo = {
    exercise: reuseRow(previous?.exercise, live) ?? live,
    name: previous !== undefined && sameName(previous.name, name) ? previous.name : name,
    previousSets: reuseList(
      previous?.previousSets ?? [],
      model.getPreviousSets(exerciseId, workoutId),
    ),
  };
  return reuseRow(previous, next);
};

/** Exercise info of every card, sharing unchanged entries (and the map) with `previous`. */
export const projectExerciseInfo = (
  model: PhoneReadModel,
  cards: readonly WorkoutExercise[],
  previous: InfoMap,
): InfoMap => {
  const next: Record<string, ExerciseInfo> = {};
  for (const card of cards) {
    if (card.exerciseId in next) continue;
    const info = infoOf(model, card.exerciseId, card.workoutId, previous[card.exerciseId]);
    if (info !== null) next[card.exerciseId] = info;
  }
  const ids = Object.keys(next);
  const unchanged =
    ids.length === Object.keys(previous).length && ids.every((id) => next[id] === previous[id]);
  return unchanged ? previous : next;
};
