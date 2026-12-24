import { type Library, libraryWhere, liveLists } from '@/features/library';
import { entersWorkout } from '@tally/shared/workout';

/** The part of the library that can be put into a workout. */
export const offeredIn: (library: Library) => Library = libraryWhere(entersWorkout);

/** Its groups that have something to offer. */
export const offeredLists = (library: Library): ReturnType<typeof liveLists> =>
  liveLists(offeredIn(library)).filter(({ exercises }) => exercises.length > 0);
