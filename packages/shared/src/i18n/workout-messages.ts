import type { MessageRef } from './format';
import { MESSAGE_KEY } from './keys';
import { DID, OF_SETS, WITH_DONE_SETS } from './plural';

/** How many of its sets an exercise of a workout has done. */
export type SetsProgress = { readonly done: number; readonly count: number };

/** «сделан 1 из 5 подходов». */
export const setsDoneMessage = ({ done, count }: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.SetsDone,
  params: { did: { count: done, word: DID }, done, count, sets: { count, word: OF_SETS } },
});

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
