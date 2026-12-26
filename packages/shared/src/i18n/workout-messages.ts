import { dayMessage } from './day-messages';
import type { MessageRef } from './format';
import { MESSAGE_KEY } from './keys';
import { DID, NOT_DONE, OF_SETS, WITH_DONE_SETS, WORKOUTS } from './plural';

/** How many of its sets an exercise of a workout has done. */
export type SetsProgress = { readonly done: number; readonly count: number };

/** «сделан 1 из 5 подходов». */
export const setsDoneMessage = ({ done, count }: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.SetsDone,
  params: { did: { count: done, word: DID }, done, count, sets: { count, word: OF_SETS } },
});

/** Of a workout that is finished: «Сделано 4 из 17 подходов». */
export const finishDoneMessage = ({ done, count }: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.WorkoutFinishDone,
  params: { done, count, sets: { count, word: OF_SETS } },
});

/** «13 не сделаны»; null: every set is done. */
export const finishLeftMessage = ({ done, count }: SetsProgress): MessageRef | null => {
  const left = count - done;
  if (left === 0) return null;
  return {
    key: MESSAGE_KEY.WorkoutFinishLeft,
    params: { count: left, notDone: { count: left, word: NOT_DONE } },
  };
};

/** A line of the sheet: «Уйдёт из идущей тренировки вместе с 2 сделанными подходами»; without any, no word of them. */
export const leavesWorkoutMessage = (done: number): MessageRef =>
  done === 0
    ? { key: MESSAGE_KEY.ExerciseDeleteWorkout }
    : {
        key: MESSAGE_KEY.ExerciseDeleteWorkoutDone,
        params: { done, sets: { count: done, word: WITH_DONE_SETS } },
      };

/** The reminder of a begun exercise: «Приседания со штангой · сделан 1 из 5 подходов.» */
export const begunMessage = (name: string, progress: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.WorkoutBegun,
  params: { name, progress: setsDoneMessage(progress) },
});

/** «Прошлый раз, 1 дек: 100×5 · 90×8»: `sets` as the card writes them, the day as of `today`. */
export const lastTimeMessage = (localDay: string, today: string, sets: string): MessageRef => ({
  key: MESSAGE_KEY.WorkoutLastTime,
  params: { day: dayMessage(localDay, today), sets },
});

/** «История и прогресс · 3 тренировки» (requirements 4.7); without a number when there is none, or it is not known. */
export const exerciseHistoryMessage = (workouts: number | null): MessageRef => {
  const history = { key: MESSAGE_KEY.ExerciseHistory };
  if (workouts === null || workouts === 0) return history;
  return {
    key: MESSAGE_KEY.ExerciseHistoryCount,
    params: { history, count: workouts, workouts: { count: workouts, word: WORKOUTS } },
  };
};
