import { compareNames } from '@tally/shared/i18n';
import type { Exercise, ExerciseType, Locale, MuscleGroup } from '@tally/shared/model';

import type { Catalog } from '@/lib/db/catalog-view';
import type { RowsById } from '@/lib/store/stable-rows';

/** An exercise of the library in one language: of the catalog, or the user's own as it is written. */
export type LibraryExercise = {
  readonly id: string;
  readonly type: ExerciseType;
  readonly muscleGroup: MuscleGroup | null;
  readonly name: string;
  readonly synonyms: readonly string[];
  readonly isOwn: boolean;
};

/** The user's own exercises by id, as the store has them. */
export type OwnExercises = RowsById<Exercise>;

export type Library = {
  /** By name, in the alphabet of the language: every list of exercises keeps this order. */
  readonly exercises: readonly LibraryExercise[];
};

/** Makes a value of an object once: the same value while the object is the same. */
const madeOnce = <K extends object, V>(make: (key: K) => V): ((key: K) => V) => {
  const made = new WeakMap<K, { readonly value: V }>();
  return (key) => {
    const known = made.get(key) ?? { value: make(key) };
    made.set(key, known);
    return known.value;
  };
};

type InLocale<T> = (locale: Locale) => T;

/** Makes a value per language once. */
const perLocale = <T>(make: InLocale<T>): InLocale<T> => {
  const made = new Map<Locale, T>();
  return (locale) => {
    const known = made.get(locale) ?? make(locale);
    made.set(locale, known);
    return known;
  };
};

type ById = ReadonlyMap<string, LibraryExercise>;

const ofCatalog = madeOnce((catalog: Catalog) =>
  perLocale(
    (locale): ById =>
      new Map(
        catalog.map(({ slug, type, muscleGroup, names, synonyms }) => [
          slug,
          {
            id: slug,
            type,
            muscleGroup,
            name: names[locale],
            synonyms: synonyms[locale],
            isOwn: false,
          },
        ]),
      ),
  ),
);

const ofOwn = madeOnce(({ id, type, muscleGroup, name }: Exercise): LibraryExercise => ({
  id,
  type,
  muscleGroup,
  name,
  synonyms: [],
  isOwn: true,
}));

const libraries = madeOnce((catalog: Catalog) =>
  madeOnce((own: OwnExercises) =>
    perLocale((locale): Library => {
      const exercises = [...ofCatalog(catalog)(locale).values(), ...Object.values(own).map(ofOwn)];
      return { exercises: exercises.sort((a, b) => compareNames(locale, a.name, b.name)) };
    }),
  ),
);

/** The library of both sources in a language, made once: the same object while all are the same. */
export const libraryIn = (catalog: Catalog, own: OwnExercises, locale: Locale): Library =>
  libraries(catalog)(own)(locale);

/** One exercise of the catalog, or of the user's own. */
export const catalogExercise = (
  catalog: Catalog,
  id: string,
  locale: Locale,
): LibraryExercise | undefined => ofCatalog(catalog)(locale).get(id);
export const ownExercise = (own: OwnExercises, id: string): LibraryExercise | undefined => {
  const row = own[id];
  return row === undefined ? undefined : ofOwn(row);
};
