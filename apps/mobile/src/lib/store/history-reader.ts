import type { ReadModel } from '@tally/shared/commands';

import { reportUnlessRefused } from '../db/report-unless-refused';
import { ERROR_KIND } from '../errors/constants';

// What a screen asks of the history when it opens. The store holds none of it (state-model.md), so the
// answer is read from the database, registered with the dispatcher once the runtime has one.

export type HistoryReader = Pick<ReadModel, 'hasFinishedWorkout'>;

let registered: HistoryReader | null = null;

export const registerHistory = (reader: HistoryReader | null): void => {
  registered = reader;
};

/**
 * Whether an own exercise stands in a finished workout, in one statement. An answer that could not be read
 * is reported and counts as yes: the archive loses nothing, and the command asks again.
 */
export const readHasFinishedWorkout = (exerciseId: string): boolean => {
  try {
    if (registered === null) throw new Error('no database yet');
    return registered.hasFinishedWorkout(exerciseId);
  } catch (error) {
    reportUnlessRefused(ERROR_KIND.HistoryRead, 'the history of an exercise', error);
    return true;
  }
};
