import type { MessageRef } from './format';
import { MESSAGE_KEY } from './keys';
import { DID, OF_SETS } from './plural';

/** How many of its sets an exercise of a workout has done. */
export type SetsProgress = { readonly done: number; readonly count: number };

/** «сделан 1 из 5 подходов». */
export const setsDoneMessage = ({ done, count }: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.SetsDone,
  params: { did: { count: done, word: DID }, done, count, sets: { count, word: OF_SETS } },
});

/** The reminder of a begun exercise: «Приседания со штангой · сделан 1 из 5 подходов.» */
export const begunMessage = (name: string, progress: SetsProgress): MessageRef => ({
  key: MESSAGE_KEY.WorkoutBegun,
  params: { name, progress: setsDoneMessage(progress) },
});
