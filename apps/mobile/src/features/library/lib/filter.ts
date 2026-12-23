import {
  EXERCISE_TYPE,
  type ExerciseType,
  type LibraryGroup,
  type MuscleGroup,
} from '@tally/shared/model';

import { listGroupOf, MUSCLE_GROUPS } from './groups';
import type { LibraryExercise } from './library';

// The filter by type (requirements 4.2, 4.4). No type is chosen: null.

export type TypeFilter = ExerciseType | null;

/** The types in the order of requirements 4.1. */
export const EXERCISE_TYPES: readonly ExerciseType[] = Object.values(EXERCISE_TYPE);

export const ofType = (
  exercises: readonly LibraryExercise[],
  filter: TypeFilter,
): readonly LibraryExercise[] =>
  filter === null ? exercises : exercises.filter(({ type }) => type === filter);

export const inGroup = (
  exercises: readonly LibraryExercise[],
  group: LibraryGroup,
): readonly LibraryExercise[] => exercises.filter((exercise) => listGroupOf(exercise) === group);

/** The types some of `exercises` have. */
export const typesAmong = (exercises: readonly LibraryExercise[]): readonly ExerciseType[] =>
  EXERCISE_TYPES.filter((type) => exercises.some((exercise) => exercise.type === type));

type GroupCount = { readonly group: MuscleGroup; readonly count: number };

/** The tiles: with a chosen type, its exercises only and no tile without any; otherwise every group. */
export const groupTiles = (
  exercises: readonly LibraryExercise[],
  filter: TypeFilter,
): readonly GroupCount[] => {
  const shown = ofType(exercises, filter);
  return MUSCLE_GROUPS.map((group) => ({ group, count: inGroup(shown, group).length })).filter(
    ({ count }) => filter === null || count > 0,
  );
};
