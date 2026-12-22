import type { MessageRef } from './format';
import { MESSAGE_KEY, type MessageKey } from './keys';
import { EXERCISES } from './plural';

/** «12 упражнений». */
export const exerciseCountMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.ExerciseCount,
  params: { count, exercises: { count, word: EXERCISES } },
});

/** What TalkBack says of a group's tile: «Грудь, 12 упражнений». */
export const groupTileMessage = (group: MessageKey, count: number): MessageRef => ({
  key: MESSAGE_KEY.LibraryTile,
  params: { group: { key: group }, count: exerciseCountMessage(count) },
});
