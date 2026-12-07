import { SET_STATUS, type WorkoutSet } from '@tally/shared/model';
import { createMemoryModel, type MemoryModel } from '@tally/shared/testing';

import type { PhoneReadModel } from '../db/phone-read-model';
import { previewCatalogIds, previewCatalogNames } from './preview-catalog';

/** The previews' model: the shared memory model plus the history lookup the screens read. */
export type PreviewModel = MemoryModel & PhoneReadModel;

const previousSets = (
  model: MemoryModel,
  exerciseId: string,
  exceptWorkoutId: string,
): readonly WorkoutSet[] => {
  const cards = model
    .rows('workout_exercises')
    .filter((c) => c.exerciseId === exerciseId && c.workoutId !== exceptWorkoutId)
    .filter((c) => model.getWorkout(c.workoutId)?.finishedAt != null);
  const last = cards.sort((a, b) =>
    (model.getWorkout(b.workoutId)?.startedAt ?? '').localeCompare(
      model.getWorkout(a.workoutId)?.startedAt ?? '',
    ),
  )[0];
  return last === undefined
    ? []
    : model.getSetsOfExercise(last.id).filter((s) => s.status === SET_STATUS.Done);
};

export const createPreviewModel = (
  seed: Parameters<typeof createMemoryModel>[0],
  userId: string,
): PreviewModel => {
  const model = createMemoryModel(seed, userId, previewCatalogIds(), previewCatalogNames());
  return Object.assign(model, {
    getPreviousSets: (exerciseId: string, exceptWorkoutId: string) =>
      previousSets(model, exerciseId, exceptWorkoutId),
  });
};
