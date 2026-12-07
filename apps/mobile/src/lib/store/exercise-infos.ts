import type { LocalizedName } from '@tally/shared/i18n';
import type { WorkoutSet } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { ExerciseInfo, WorkoutProjection } from './app-state';
import { reuseList, reuseRow } from './stable-rows';

// Card exercises' info for the store, all keys at once: live row and name always, last time's
// sets (one statement for every stale key) only where history changed, the key is new, or its
// aliases changed (a merge). Unchanged infos keep their objects.

type Infos = WorkoutProjection['exerciseInfo'];

const sameName = (a: LocalizedName | null, b: LocalizedName | null): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

const NO_SETS: ReadonlyMap<string, readonly WorkoutSet[]> = new Map();

/** Infos of `keys` (card exercise ids); a key whose library row is gone is absent. */
export const exerciseInfosOf = (
  model: PhoneReadModel,
  workoutId: string,
  keys: readonly string[],
  previous: Infos,
  history: boolean,
): Record<string, ExerciseInfo> => {
  const lookup = model.getExerciseLookup(keys);
  const stale = new Map<string, readonly string[]>();
  for (const [key, found] of lookup) {
    const old = previous[key];
    if (history || old === undefined || !sameList(old.aliases, found.aliases))
      stale.set(key, found.aliases);
  }
  const sets = stale.size === 0 ? NO_SETS : model.getPreviousSetsOf(stale, workoutId);
  const infos: Record<string, ExerciseInfo> = {};
  for (const [key, found] of lookup) {
    const old = previous[key];
    const next: ExerciseInfo = {
      exercise: reuseRow(old?.exercise, found.live) ?? found.live,
      name: old !== undefined && sameName(old.name, found.name) ? old.name : found.name,
      aliases:
        old !== undefined && sameList(old.aliases, found.aliases) ? old.aliases : found.aliases,
      previousSets: stale.has(key)
        ? reuseList(old?.previousSets ?? [], sets.get(key) ?? [])
        : (old?.previousSets ?? []),
    };
    infos[key] = reuseRow(old, next) ?? next;
  }
  return infos;
};

/** `next`, or `previous` when it holds the same keys with the same objects. */
export const sameRecord = <T>(
  previous: Readonly<Record<string, T>>,
  next: Readonly<Record<string, T>>,
): Readonly<Record<string, T>> => {
  const keys = Object.keys(next);
  const same =
    keys.length === Object.keys(previous).length && keys.every((k) => next[k] === previous[k]);
  return same ? previous : next;
};
