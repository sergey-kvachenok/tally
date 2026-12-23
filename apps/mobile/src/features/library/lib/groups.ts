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

/** Whether the library has a screen of it. */
export const isLibraryGroup = (value: unknown): value is LibraryGroup =>
  isMuscleGroup(value) || value === WITHOUT_GROUP;

/** What found exercises are listed under: cardio has no muscle group (requirements 2.2). */
export type ListGroup = LibraryGroup | typeof EXERCISE_TYPE.Cardio;

/** In the order they are listed: the muscle groups, then cardio, then the ones without a group. */
export const LIST_GROUPS: readonly ListGroup[] = [
  ...MUSCLE_GROUPS,
  EXERCISE_TYPE.Cardio,
  WITHOUT_GROUP,
];

export const listGroupOf = ({
  type,
  muscleGroup,
}: Pick<LibraryExercise, 'type' | 'muscleGroup'>): ListGroup => {
  if (type === EXERCISE_TYPE.Cardio) return EXERCISE_TYPE.Cardio;
  return muscleGroup ?? WITHOUT_GROUP;
};
