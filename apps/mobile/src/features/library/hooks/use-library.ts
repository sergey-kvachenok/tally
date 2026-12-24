import type { Group } from '@tally/shared/exercise';
import type { GroupKey } from '@tally/shared/model';

import { useLocale } from '@/lib/i18n/use-messages';
import {
  readAppState,
  readShownCatalog,
  useAppStore,
  useShownCatalog,
} from '@/lib/store/use-app-store';

import {
  archiveOf,
  exerciseIn,
  groupsOf,
  type Library,
  type LibraryExercise,
  libraryIn,
  listGroupIn,
} from '../lib/library';

/**
 * The catalog as the user has it and the user's own exercises, by their groups, in the language of the
 * interface; null until the catalog is read.
 */
export const useLibrary = (): Library | null => {
  const locale = useLocale();
  const catalog = useShownCatalog((shown) => shown);
  return useAppStore((rows) => (catalog === null ? null : libraryIn(catalog, rows, locale)));
};

/**
 * What an exercise is in the archive with: its group's key, null for by itself, undefined when it is not
 * there or there is no such exercise.
 */
export const useInArchive = (id: string): GroupKey | null | undefined => {
  const locale = useLocale();
  return useAppStore((rows) => {
    const exercise = exerciseIn(readShownCatalog() ?? [], rows, id, locale);
    const inArchive = exercise === undefined ? null : archiveOf(rows, id, exercise);
    if (inArchive === null) return undefined;
    return inArchive.kind === 'group' ? inArchive.group.key : null;
  });
};

/** Every group of the user in their order, those in the archive too. */
export const useGroups = (): readonly Group[] => useAppStore(groupsOf);

/** The group, or the list of what is in none, a screen is of; undefined when there is none. */
export const useListGroup = (key: GroupKey): Group | undefined =>
  useAppStore((rows) => listGroupIn(rows, key));

/**
 * A field of one exercise, a primitive: another catalog, another own exercise or another edit renders a
 * row again only when the row shows something else. It is made of two stores, so each is watched for
 * the same value.
 */
export const useExerciseField = <F extends 'name' | 'type'>(
  id: string,
  field: F,
): LibraryExercise[F] | undefined => {
  const locale = useLocale();
  const read = () => {
    const catalog = readShownCatalog();
    if (catalog === null) return undefined;
    return exerciseIn(
      catalog,
      readAppState((rows) => rows),
      id,
      locale,
    )?.[field];
  };
  useAppStore(read);
  return useShownCatalog(read);
};
