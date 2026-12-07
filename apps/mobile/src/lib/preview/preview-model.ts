import { TABLE_NAME, SET_STATUS, type WorkoutSet } from '@tally/shared/model';
import { createMemoryModel, type MemoryModel } from '@tally/shared/testing';

import { exerciseLookupOf } from '../db/exercise-lookup';
import type { PhoneReadModel } from '../db/phone-read-model';
import { previewCatalogIds, previewCatalogNames } from './preview-catalog';

/** The previews' model: the shared memory model plus the batched reads the store makes. */
export type PreviewModel = MemoryModel & PhoneReadModel;

const T = TABLE_NAME;

const previousSets = (
  model: MemoryModel,
  aliases: readonly string[],
  exceptWorkoutId: string,
): readonly WorkoutSet[] => {
  const startedAt = (workoutId: string) => model.getWorkout(workoutId)?.startedAt ?? '';
  const done = (cardId: string) =>
    model.getSetsOfExercise(cardId).filter((s) => s.status === SET_STATUS.Done);
  const cards = model
    .rows(T.WorkoutExercises)
    .filter((c) => aliases.includes(c.exerciseId) && c.workoutId !== exceptWorkoutId)
    .filter((c) => model.getWorkout(c.workoutId)?.finishedAt != null && done(c.id).length > 0)
    .sort((a, b) => startedAt(b.workoutId).localeCompare(startedAt(a.workoutId)));
  const last = cards[0]?.workoutId;
  return cards.filter((c) => c.workoutId === last).flatMap((c) => done(c.id));
};

const batchReadsOf = (model: MemoryModel): Omit<PhoneReadModel, keyof MemoryModel> => ({
  getSetsOfWorkout: (workoutId) =>
    model.getExercisesOfWorkout(workoutId).flatMap((c) => model.getSetsOfExercise(c.id)),
  getRowsByIds: (table, ids) =>
    model.rows(table).filter((row) => ids.includes((row as { readonly id: string }).id)),
  getExerciseLookup: (keys) =>
    exerciseLookupOf(
      {
        exercisesWhere: (ids) =>
          model
            .rows(T.UserExercises)
            .filter(
              (r) => ids.includes(r.id) || (r.mergedInto !== null && ids.includes(r.mergedInto)),
            ),
        catalogNamesOf: (ids) => new Map(ids.map((id) => [id, model.getCatalogNames(id)])),
      },
      keys,
    ),
  getPreviousSetsOf: (aliasesByKey, exceptWorkoutId) =>
    new Map(
      [...aliasesByKey]
        .map(([key, aliases]) => [key, previousSets(model, aliases, exceptWorkoutId)] as const)
        .filter(([, sets]) => sets.length > 0),
    ),
});

export const createPreviewModel = (
  seed: Parameters<typeof createMemoryModel>[0],
  userId: string,
): PreviewModel => {
  const model = createMemoryModel(seed, userId, previewCatalogIds(), previewCatalogNames());
  return Object.assign(model, batchReadsOf(model));
};
