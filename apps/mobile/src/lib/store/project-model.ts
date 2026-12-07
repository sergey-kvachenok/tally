import type { PhoneReadModel } from '../db/phone-read-model';
import type { ExerciseInfo, WorkoutProjection } from './app-state';
import { EMPTY_PROJECTION } from './app-state';
import { byId, cardOrder, sameIds, setOrder } from './normalized';
import { exerciseInfoOf } from './project-exercises';
import { reuseRow } from './stable-rows';

// The full projection: only when a workout opens (start, restore after a restart) and after a
// repair from the server. Every command and every pulled row patches the store instead
// (apply-touched.ts). Unchanged objects are shared with `previous`.

const exerciseInfoAll = (
  model: PhoneReadModel,
  workoutId: string,
  exerciseIds: readonly string[],
  previous: WorkoutProjection['exerciseInfo'],
): WorkoutProjection['exerciseInfo'] => {
  const next: Record<string, ExerciseInfo> = {};
  for (const id of exerciseIds) {
    const info = exerciseInfoOf(model, id, workoutId, previous[id]);
    if (info !== null) next[id] = info;
  }
  const ids = Object.keys(next);
  const same =
    ids.length === Object.keys(previous).length && ids.every((id) => next[id] === previous[id]);
  return same ? previous : next;
};

export const projectModel = (
  model: PhoneReadModel,
  previous: WorkoutProjection,
): WorkoutProjection => {
  const settings = reuseRow(previous.settings, model.getSettings(model.userId));
  const workout = reuseRow(previous.workout, model.getActiveWorkout(model.userId));
  if (workout === null) return { ...EMPTY_PROJECTION, settings };
  // Last time's sets belong to this workout; another workout starts a fresh cache.
  const cache = previous.workout?.id === workout.id ? previous : EMPTY_PROJECTION;
  const cards = model.getExercisesOfWorkout(workout.id);
  const sets = cards.flatMap((card) => model.getSetsOfExercise(card.id));
  const setIdsByCard: Record<string, readonly string[]> = {};
  for (const card of cards) {
    const ids = setOrder(sets.filter((set) => set.workoutExerciseId === card.id));
    setIdsByCard[card.id] = sameIds(cache.setIdsByCard[card.id], ids);
  }
  return {
    workout,
    cardsById: byId(cache.cardsById, cards),
    cardIds: sameIds(cache.cardIds, cardOrder(cards)),
    setsById: byId(cache.setsById, sets),
    setIdsByCard,
    notesById: byId(cache.notesById, model.getNotesOfWorkout(workout.id)),
    draft: reuseRow(cache.draft, model.getWorkoutDraft(workout.id)),
    settings,
    exerciseInfo: exerciseInfoAll(
      model,
      workout.id,
      [...new Set(cards.map((card) => card.exerciseId))],
      cache.exerciseInfo,
    ),
  };
};
