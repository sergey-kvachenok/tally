import { EXERCISE_TYPE, MUSCLE_GROUP, type MuscleGroup } from '@tally/shared/model';

import type { LibraryExercise } from './library';

/** The muscle groups in the order of requirements 2.2. */
export const MUSCLE_GROUPS: readonly MuscleGroup[] = Object.values(MUSCLE_GROUP);

export const isMuscleGroup = (value: unknown): value is MuscleGroup =>
  MUSCLE_GROUPS.some((group) => group === value);

/** What found exercises are listed under: cardio has no muscle group (requirements 2.2). */
export type ListGroup = MuscleGroup | typeof EXERCISE_TYPE.Cardio;

/** In the order they are listed: the muscle groups, then cardio. */
export const LIST_GROUPS: readonly ListGroup[] = [...MUSCLE_GROUPS, EXERCISE_TYPE.Cardio];

export const listGroupOf = ({ muscleGroup }: LibraryExercise): ListGroup =>
  muscleGroup ?? EXERCISE_TYPE.Cardio;
