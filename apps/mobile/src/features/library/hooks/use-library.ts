import { useLocale } from '@/lib/i18n/use-messages';
import { useShownCatalog } from '@/lib/store/use-app-store';

import { type Library, type LibraryExercise, libraryIn } from '../lib/library';

/** The library in the language of the interface; null until the catalog is read. */
export const useLibrary = (): Library | null => {
  const locale = useLocale();
  return useShownCatalog((catalog) => (catalog === null ? null : libraryIn(catalog, locale)));
};

/** One exercise: its row renders again only when the exercise is another one. */
export const useLibraryExercise = (id: string): LibraryExercise | undefined => {
  const locale = useLocale();
  return useShownCatalog((catalog) =>
    catalog === null ? undefined : libraryIn(catalog, locale).byId.get(id),
  );
};
