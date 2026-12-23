import { useLocale } from '@/lib/i18n/use-messages';
import { useShownCatalog } from '@/lib/store/use-app-store';

import { type Library, type LibraryExercise, libraryIn } from '../lib/library';

/** The library in the language of the interface; null until the catalog is read. */
export const useLibrary = (): Library | null => {
  const locale = useLocale();
  return useShownCatalog((catalog) => (catalog === null ? null : libraryIn(catalog, locale)));
};

/**
 * A field of one exercise, a primitive: another catalog renders a row again only when the row shows
 * something else.
 */
export const useExerciseField = <F extends 'name' | 'type'>(
  id: string,
  field: F,
): LibraryExercise[F] | undefined => {
  const locale = useLocale();
  return useShownCatalog((catalog) =>
    catalog === null ? undefined : libraryIn(catalog, locale).byId.get(id)?.[field],
  );
};
