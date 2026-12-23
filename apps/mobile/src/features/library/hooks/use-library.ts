import { useLocale } from '@/lib/i18n/use-messages';
import { selectOwnExercises } from '@/lib/store/selectors';
import { useAppStore, useShownCatalog } from '@/lib/store/use-app-store';

import {
  catalogExercise,
  type Library,
  type LibraryExercise,
  libraryIn,
  ownExercise,
} from '../lib/library';

/** The catalog and the user's own exercises, in the language of the interface; null until the catalog is read. */
export const useLibrary = (): Library | null => {
  const locale = useLocale();
  const own = useAppStore(selectOwnExercises);
  return useShownCatalog((catalog) => (catalog === null ? null : libraryIn(catalog, own, locale)));
};

/**
 * A field of one exercise, a primitive: another catalog or another own exercise renders a row again
 * only when the row shows something else.
 */
export const useExerciseField = <F extends 'name' | 'type' | 'isOwn'>(
  id: string,
  field: F,
): LibraryExercise[F] | undefined => {
  const locale = useLocale();
  const ofOwn = useAppStore((state) => ownExercise(selectOwnExercises(state), id)?.[field]);
  const ofCatalog = useShownCatalog((catalog) =>
    catalog === null ? undefined : catalogExercise(catalog, id, locale)?.[field],
  );
  return ofOwn ?? ofCatalog;
};
