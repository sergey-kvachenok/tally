import { useLocale } from '@/lib/i18n/use-messages';
import { selectArchived, selectCatalogEdits, selectOwnExercises } from '@/lib/store/selectors';
import {
  readAppState,
  readShownCatalog,
  useAppStore,
  useShownCatalog,
} from '@/lib/store/use-app-store';

import { exerciseIn, type Library, type LibraryExercise, libraryIn } from '../lib/library';

/**
 * The catalog as the user has it, without the archive, and the user's own exercises, in the language of
 * the interface; null until the catalog is read.
 */
export const useLibrary = (): Library | null => {
  const locale = useLocale();
  const own = useAppStore(selectOwnExercises);
  const edits = useAppStore(selectCatalogEdits);
  const archived = useAppStore(selectArchived);
  return useShownCatalog((catalog) =>
    catalog === null ? null : libraryIn({ catalog, own, edits, archived }, locale),
  );
};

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
    const own = readAppState(selectOwnExercises);
    const edits = readAppState(selectCatalogEdits);
    const archived = readAppState(selectArchived);
    return exerciseIn({ catalog, own, edits, archived }, id, locale)?.[field];
  };
  useAppStore(read);
  return useShownCatalog(read);
};
