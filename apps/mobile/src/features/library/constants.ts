import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { EXERCISE_TYPE, type ExerciseType, MUSCLE_GROUP, WITHOUT_GROUP } from '@tally/shared/model';

import { ICON, type IconName } from '@/components/ui';

import type { ListGroup } from './lib/groups';

export const TYPE_LABEL: Readonly<Record<ExerciseType, MessageKey>> = {
  [EXERCISE_TYPE.WeightReps]: MESSAGE_KEY.TypeWeightReps,
  [EXERCISE_TYPE.Bodyweight]: MESSAGE_KEY.TypeBodyweight,
  [EXERCISE_TYPE.Time]: MESSAGE_KEY.TypeTime,
  [EXERCISE_TYPE.Cardio]: MESSAGE_KEY.TypeCardio,
};

export const TYPE_ICON: Readonly<Record<ExerciseType, IconName>> = {
  [EXERCISE_TYPE.WeightReps]: ICON.Barbell,
  [EXERCISE_TYPE.Bodyweight]: ICON.Person,
  [EXERCISE_TYPE.Time]: ICON.Stopwatch,
  [EXERCISE_TYPE.Cardio]: ICON.Heartbeat,
};

export const GROUP_LABEL: Readonly<Record<ListGroup, MessageKey>> = {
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
  // Cardio has no muscle group: it is listed under its type.
  [EXERCISE_TYPE.Cardio]: TYPE_LABEL[EXERCISE_TYPE.Cardio],
  [WITHOUT_GROUP]: MESSAGE_KEY.GroupNone,
};
