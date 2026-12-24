import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { EXERCISE_TYPE, type ExerciseType } from '@tally/shared/model';

import { ICON, type IconName } from '@/components/ui';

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

/** How many letters of its name stand for a group of the user's own (requirements 4.1). */
export const GROUP_LETTERS = 2;

/** Two taps closer than this are one, tapped twice. */
export const DOUBLE_TAP_MS = 400;
