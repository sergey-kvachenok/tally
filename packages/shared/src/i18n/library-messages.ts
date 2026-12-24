import type { Group } from '../exercise/groups';
import type { MessageRef } from './format';
import { groupName } from './group-names';
import { MESSAGE_KEY } from './keys';
import { EXERCISES, WILL_GO } from './plural';

/** «12 упражнений». */
export const exerciseCountMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.ExerciseCount,
  params: { count, exercises: { count, word: EXERCISES } },
});

/** The line under the tiles: «2 упражнения без группы». */
export const withoutGroupMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.LibraryWithoutGroup,
  params: { count: exerciseCountMessage(count) },
});

/** What TalkBack says of a group's tile: «Грудь, 12 упражнений». */
export const groupTileMessage = (group: Group, count: number): MessageRef => ({
  key: MESSAGE_KEY.LibraryTile,
  params: { group: groupName(group), count: exerciseCountMessage(count) },
});

/** A line of the sheet: «8 упражнений уйдут в архив вместе с группой». */
export const groupArchiveMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.GroupArchiveExercises,
  params: { count: exerciseCountMessage(count), willGo: { count, word: WILL_GO } },
});

/** What is said after it: «В архиве: Грудь (8 упражнений)». */
export const groupArchivedMessage = (group: Group, count: number): MessageRef => ({
  key: MESSAGE_KEY.ToastGroupArchived,
  params: { name: groupName(group), count: exerciseCountMessage(count) },
});
