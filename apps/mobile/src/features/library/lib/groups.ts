import { hasMuscleGroup } from '@tally/shared/exercise';
import {
  EXERCISE_TYPE,
  type LibraryGroup,
  MUSCLE_GROUP,
  type MuscleGroup,
  WITHOUT_GROUP,
} from '@tally/shared/model';

import type { LibraryExercise } from './library';

/** The muscle groups in the order of requirements 2.2. */
export const MUSCLE_GROUPS: readonly MuscleGroup[] = Object.values(MUSCLE_GROUP);

export const isMuscleGroup = (value: unknown): value is MuscleGroup =>
  MUSCLE_GROUPS.some((group) => group === value);

/** In the order they are listed: the muscle groups, then cardio, then the ones without a group. */
export const LIST_GROUPS: readonly LibraryGroup[] = [
  ...MUSCLE_GROUPS,
  EXERCISE_TYPE.Cardio,
  WITHOUT_GROUP,
];

/** Whether the library has a screen of it. */
export const isLibraryGroup = (value: unknown): value is LibraryGroup =>
  LIST_GROUPS.some((group) => group === value);

/** Where an exercise is listed: cardio has no muscle group (requirements 2.2). */
export const listGroupOf = ({
  type,
  muscleGroup,
}: Pick<LibraryExercise, 'type' | 'muscleGroup'>): LibraryGroup =>
  hasMuscleGroup({ type }) ? (muscleGroup ?? WITHOUT_GROUP) : EXERCISE_TYPE.Cardio;
