import { CARDIO_LIST, type Group, WITHOUT_GROUP_LIST } from '@tally/shared/exercise';
import { EXERCISE_TYPE, type ExerciseType, type GroupKey } from '@tally/shared/model';

import { type Library, type LibraryExercise, type LibraryList, liveLists } from './library';

// The filter by type (requirements 4.2, 4.4). No type is chosen: null.

export type TypeFilter = ExerciseType | null;

/** The types in the order of requirements 4.1. */
export const EXERCISE_TYPES: readonly ExerciseType[] = Object.values(EXERCISE_TYPE);

export const ofType = (
  exercises: readonly LibraryExercise[],
  filter: TypeFilter,
): readonly LibraryExercise[] =>
  filter === null ? exercises : exercises.filter(({ type }) => type === filter);

export const listIn = ({ lists }: Library, key: GroupKey): LibraryList | undefined =>
  lists.find(({ group }) => group.key === key);

/** The types some of `exercises` have. */
export const typesAmong = (exercises: readonly LibraryExercise[]): readonly ExerciseType[] =>
  EXERCISE_TYPES.filter((type) => exercises.some((exercise) => exercise.type === type));

/** Whether it is a group, which has a tile, a menu and a place among the others. */
export const isGroup = (group: Group): boolean =>
  group !== CARDIO_LIST && group !== WITHOUT_GROUP_LIST;

type GroupCount = { readonly group: Group; readonly count: number };

/** The tiles: with a chosen type, its exercises only and no tile without any; otherwise every group. */
export const groupTiles = (library: Library, filter: TypeFilter): readonly GroupCount[] =>
  liveLists(library)
    .filter(({ group }) => isGroup(group))
    .map(({ group, exercises }) => ({ group, count: ofType(exercises, filter).length }))
    .filter(({ count }) => filter === null || count > 0);
