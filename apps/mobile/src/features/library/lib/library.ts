import { compareNames } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';

import type { Catalog, CatalogExercise } from '@/lib/db/catalog-view';

/** An exercise of the library in one language. */
export type LibraryExercise = Pick<CatalogExercise, 'type' | 'muscleGroup'> & {
  readonly id: string;
  readonly name: string;
  readonly synonyms: readonly string[];
};

export type Library = {
  /** By name, in the alphabet of the language: every list of exercises keeps this order. */
  readonly exercises: readonly LibraryExercise[];
  readonly byId: ReadonlyMap<string, LibraryExercise>;
};

const libraryOf = (catalog: Catalog, locale: Locale): Library => {
  const exercises = catalog
    .map(({ slug, type, muscleGroup, names, synonyms }) => ({
      id: slug,
      type,
      muscleGroup,
      name: names[locale],
      synonyms: synonyms[locale],
    }))
    .sort((a, b) => compareNames(locale, a.name, b.name));
  return { exercises, byId: new Map(exercises.map((exercise) => [exercise.id, exercise])) };
};

const made = new WeakMap<Catalog, Map<Locale, Library>>();

/** The library of a catalog in a language, made once: the same object while both are the same. */
export const libraryIn = (catalog: Catalog, locale: Locale): Library => {
  const ofCatalog = made.get(catalog) ?? new Map<Locale, Library>();
  made.set(catalog, ofCatalog);
  const library = ofCatalog.get(locale) ?? libraryOf(catalog, locale);
  ofCatalog.set(locale, library);
  return library;
};
