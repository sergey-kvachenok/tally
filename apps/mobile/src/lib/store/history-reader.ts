import type { ReadModel } from '@tally/shared/commands';

import { reportUnlessRefused } from '../db/report-unless-refused';
import { ERROR_KIND } from '../errors/constants';

// What a screen asks of the history when it opens. The store holds none of it (state-model.md), so the
// answer is read from the database, registered with the dispatcher once the runtime has one.

export type HistoryReader = Pick<ReadModel, 'countFinishedWorkouts'>;

let registered: HistoryReader | null = null;

export const registerHistory = (reader: HistoryReader | null): void => {
  registered = reader;
};

/**
 * In how many finished workouts an exercise stands, in one statement. An answer that could not be read is
 * reported and is null: then an own exercise counts as one of the history, for the archive loses nothing.
 */
export const readWorkoutCount = (key: string): number | null => {
  try {
    if (registered === null) throw new Error('no database yet');
    return registered.countFinishedWorkouts(key);
  } catch (error) {
    reportUnlessRefused(ERROR_KIND.HistoryRead, 'the history of an exercise', error);
    return null;
  }
};
