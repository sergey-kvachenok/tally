import type { Group } from '../exercise/groups';
import { type LibraryGroup, WITHOUT_GROUP } from '../model/app-routes';
import { EXERCISE_TYPE, MUSCLE_GROUP } from '../model/exercise-constants';
import type { MessageRef } from './format';
import { MESSAGE_KEY, type MessageKey } from './keys';

/** The names the app gives: of the muscle groups, and of the lists of what is in no group. */
const GROUP_LABEL: Readonly<Record<LibraryGroup, MessageKey>> = {
  [MUSCLE_GROUP.Chest]: MESSAGE_KEY.GroupChest,
  [MUSCLE_GROUP.UpperBack]: MESSAGE_KEY.GroupUpperBack,
  [MUSCLE_GROUP.Lats]: MESSAGE_KEY.GroupLats,
  [MUSCLE_GROUP.Shoulders]: MESSAGE_KEY.GroupShoulders,
  [MUSCLE_GROUP.Biceps]: MESSAGE_KEY.GroupBiceps,
  [MUSCLE_GROUP.Triceps]: MESSAGE_KEY.GroupTriceps,
  [MUSCLE_GROUP.Forearms]: MESSAGE_KEY.GroupForearms,
  [MUSCLE_GROUP.Core]: MESSAGE_KEY.GroupCore,
  [MUSCLE_GROUP.Quads]: MESSAGE_KEY.GroupQuads,
  [MUSCLE_GROUP.Hamstrings]: MESSAGE_KEY.GroupHamstrings,
  [MUSCLE_GROUP.Glutes]: MESSAGE_KEY.GroupGlutes,
  [MUSCLE_GROUP.Calves]: MESSAGE_KEY.GroupCalves,
  // Cardio is in no group: it is listed under its type.
  [EXERCISE_TYPE.Cardio]: MESSAGE_KEY.TypeCardio,
  [WITHOUT_GROUP]: MESSAGE_KEY.GroupNone,
};

/** The name of a group of either kind: a parameter of a message, or a text by itself (formatParam). */
export const groupName = ({ key, ownName }: Group): string | MessageRef =>
  // A group without a name of its own is one of the app's.
  ownName ?? { key: GROUP_LABEL[key as LibraryGroup] };
