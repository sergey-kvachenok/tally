import { SET_TYPE, type WorkoutSet } from '@tally/shared/model';

import { isDoneWork } from './feed-order';
import type { SetValues } from './placeholders';

// The one line of a folded card (requirements "Лента"): done work sets × the last weight, or
// the planned work sets × the reps (or time) they offer.

export type CardSummary = {
  readonly count: number;
  readonly values: SetValues | null;
  /** Which value the line shows: done → the weight (or time), planned → the reps (or time). */
  readonly done: boolean;
};

export const cardSummaryOf = (
  rows: readonly { readonly set: WorkoutSet; readonly placeholder: SetValues | null }[],
): CardSummary => {
  const work = rows.filter((row) => row.set.setType !== SET_TYPE.Warmup);
  const done = work.filter((row) => isDoneWork(row.set));
  const last: WorkoutSet | undefined = done.at(-1)?.set;
  if (last !== undefined) return { count: done.length, values: last, done: true };
  return { count: work.length, values: work[0]?.placeholder ?? null, done: false };
};
