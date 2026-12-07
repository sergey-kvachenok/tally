import type { WorkoutSet } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { WorkoutProjection } from './app-state';
import { EMPTY_PROJECTION } from './app-state';
import { exerciseInfosOf, sameRecord } from './exercise-infos';
import { byId, cardOrder, sameIds, setOrder } from './normalized';
import { reuseRow } from './stable-rows';

// The full projection: when a workout opens (start, restore after a restart), after a discard,
// and after every sync write (pull, Realtime: point updates for sync are part 2). One
// statement per table. Unchanged objects are shared with `previous`.

export type ProjectOptions = {
  /** Rows of other workouts may have changed (sync): read last time's sets again. */
  readonly history?: boolean;
};

const setIdsOf = (
  cache: WorkoutProjection,
  cardIds: readonly string[],
  sets: readonly WorkoutSet[],
): Record<string, readonly string[]> => {
  const byCard = new Map<string, WorkoutSet[]>(cardIds.map((id) => [id, []]));
  for (const set of sets) byCard.get(set.workoutExerciseId)?.push(set);
  const setIdsByCard: Record<string, readonly string[]> = {};
  for (const [cardId, cardSets] of byCard) {
    setIdsByCard[cardId] = sameIds(cache.setIdsByCard[cardId], setOrder(cardSets));
  }
  return setIdsByCard;
};

export const projectModel = (
  model: PhoneReadModel,
  previous: WorkoutProjection,
  options: ProjectOptions = {},
): WorkoutProjection => {
  const settings = reuseRow(previous.settings, model.getSettings(model.userId));
  const workout = reuseRow(previous.workout, model.getActiveWorkout(model.userId));
  if (workout === null) return { ...EMPTY_PROJECTION, settings };
  // Last time's sets belong to this workout; another workout starts a fresh cache.
  const cache = previous.workout?.id === workout.id ? previous : EMPTY_PROJECTION;
  const cards = model.getExercisesOfWorkout(workout.id);
  const cardIds = cards.map((card) => card.id);
  const sets = model.getSetsOfWorkout(workout.id);
  const keys = [...new Set(cards.map((card) => card.exerciseId))];
  const infos = exerciseInfosOf(
    model,
    workout.id,
    keys,
    cache.exerciseInfo,
    options.history ?? false,
  );
  return {
    workout,
    cardsById: byId(cache.cardsById, cards),
    cardIds: sameIds(cache.cardIds, cardOrder(cards)),
    setsById: byId(cache.setsById, sets),
    setIdsByCard: sameRecord(cache.setIdsByCard, setIdsOf(cache, cardIds, sets)),
    notesById: byId(cache.notesById, model.getNotesOfWorkout(workout.id)),
    draft: reuseRow(cache.draft, model.getWorkoutDraft(workout.id)),
    settings,
    exerciseInfo: sameRecord(cache.exerciseInfo, infos),
  };
};
