import type { ReadModel } from '@tally/shared/commands';
import { type Recording, setFieldsOf } from '@tally/shared/exercise';
import { NO_PAST_TIMES, type PastTime, type PastTimes, pastTimesOf } from '@tally/shared/workout';

import { reportUnlessRefused } from '../db/report-unless-refused';
import { ERROR_KIND } from '../errors/constants';

// What the app asks of the history. The store holds none of it (state-model.md): the answer is read from the
// database, registered with the dispatcher once the runtime has one. What a running workout asks is kept
// here while it runs, so an exercise is read once.

export type HistoryReader = Pick<ReadModel, 'countFinishedWorkouts' | 'getPastSets'>;

let registered: HistoryReader | null = null;

/** The best and the last time of each exercise that was asked of; null: it could not be read. */
const pastTimes = new Map<string, PastTimes | null>();

/**
 * Called when a workout begins, ends or comes back, and when rows come from no command: what was read may
 * be old, and it is of the workout that runs, so there is never more of it than that one has exercises.
 */
export const forgetPastTimes = (): void => {
  pastTimes.clear();
};

export const registerHistory = (reader: HistoryReader | null): void => {
  registered = reader;
  forgetPastTimes();
};

const readerNow = (): HistoryReader => {
  if (registered === null) throw new Error('no database yet');
  return registered;
};

const told = (error: unknown): null => {
  reportUnlessRefused(ERROR_KIND.HistoryRead, 'the history of an exercise', error);
  return null;
};

/**
 * In how many finished workouts an exercise stands, in one statement. An answer that could not be read is
 * reported and is null: then an own exercise counts as one of the history, for the archive loses nothing.
 */
export const readWorkoutCount = (key: string): number | null => {
  try {
    return readerNow().countFinishedWorkouts(key);
  } catch (error) {
    return told(error);
  }
};

/** Which times count depends on what the exercise records, so another type is another answer. */
const slotOf = (key: string, exercise: Recording): string =>
  [key, exercise.type, ...setFieldsOf(exercise)].join(' ');

/**
 * The best and the last time of an exercise under what it records now, both in one statement and once in a
 * workout. It throws when the history cannot be read: nothing is written then, rather than a card that
 * starts from other numbers and does not say so.
 */
export const readPastTimes = (key: string, exercise: Recording): PastTimes => {
  const slot = slotOf(key, exercise);
  const known = pastTimes.get(slot);
  if (known !== undefined && known !== null) return known;
  const times = pastTimesOf(exercise, readerNow().getPastSets(key));
  pastTimes.set(slot, times);
  return times;
};

/** An exercise that is only being created was never done: nothing is read for it. */
export const knowNoPastTimes = (key: string, exercise: Recording): void => {
  pastTimes.set(slotOf(key, exercise), NO_PAST_TIMES);
};

/**
 * The last time, for a card that shows it: read when the exercise entered, and again only after a start of
 * the app. When it cannot be read, that is reported once and the card has none.
 */
export const readLastTime = (key: string, exercise: Recording): PastTime | null => {
  const slot = slotOf(key, exercise);
  if (pastTimes.get(slot) === null) return null;
  try {
    return readPastTimes(key, exercise).last;
  } catch (error) {
    pastTimes.set(slot, null);
    return told(error);
  }
};
