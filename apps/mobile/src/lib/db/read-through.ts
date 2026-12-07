import type { ReadModel } from '@tally/shared/commands';

import type { PhoneReadModel } from './phone-read-model';

// A read model that reads each row once while one command is described and applied: the
// appliers ask for the same workout, card or draft several times. Made per command and
// dropped before the store reads what the command wrote, so it never serves a stale row.

const CACHED = [
  'getWorkout',
  'getActiveWorkout',
  'getWorkoutExercise',
  'getExercisesOfWorkout',
  'getSet',
  'getSetsOfExercise',
  'getSettings',
  'getExercise',
  'getExerciseByCatalogId',
  'hasCatalogExercise',
  'getCatalogNames',
  'getNote',
  'getNotesOfWorkout',
  'getWorkoutDraft',
] as const satisfies readonly (keyof ReadModel)[];

type Reader = (id: string) => unknown;

export const readThrough = (model: PhoneReadModel): PhoneReadModel => {
  const cache = new Map<string, unknown>();
  const cached: Record<string, Reader> = {};
  for (const key of CACHED) {
    const read = (model[key] as Reader).bind(model);
    cached[key] = (id) => {
      const slot = `${key}:${id}`;
      if (cache.has(slot)) return cache.get(slot);
      const value = read(id);
      cache.set(slot, value);
      return value;
    };
  }
  return { ...model, ...cached };
};
