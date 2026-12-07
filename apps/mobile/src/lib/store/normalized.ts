import type { WorkoutExercise, WorkoutSet } from '@tally/shared/model';

import { reuseRow } from './stable-rows';

// The normalized slices' building blocks: maps by id that keep every unchanged row object,
// ordered id lists that keep their array while the order is the same.

type Row = { readonly id: string };

/** `previous` with `rows` merged in by id, unchanged rows keeping their objects. */
export const byId = <T extends Row>(
  previous: Readonly<Record<string, T>>,
  rows: readonly T[],
): Readonly<Record<string, T>> => {
  const next: Record<string, T> = {};
  for (const row of rows) next[row.id] = reuseRow(previous[row.id], row) ?? row;
  const ids = Object.keys(next);
  const same =
    ids.length === Object.keys(previous).length && ids.every((id) => next[id] === previous[id]);
  return same ? previous : next;
};

/** `next`, or `previous` when it holds the same ids in the same order. */
export const sameIds = (previous: readonly string[] | undefined, next: readonly string[]) =>
  previous?.length === next.length && previous.every((id, i) => id === next[i]) ? previous : next;

/** Card ids by position, ties by id (as SQLite orders them). */
export const cardOrder = (cards: readonly WorkoutExercise[]): readonly string[] =>
  [...cards]
    .sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((card) => card.id);

/** Set ids by number. */
export const setOrder = (sets: readonly WorkoutSet[]): readonly string[] =>
  [...sets].sort((a, b) => a.setNo - b.setNo).map((set) => set.id);
