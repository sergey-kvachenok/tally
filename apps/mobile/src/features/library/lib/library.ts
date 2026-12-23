import { catalogFields, exerciseAsEdited } from '@tally/shared/exercise';
import { compareNames } from '@tally/shared/i18n';
import type {
  ArchivedExercise,
  Exercise,
  ExerciseEdits,
  ExerciseType,
  Locale,
  MuscleGroup,
} from '@tally/shared/model';

import type { Catalog, CatalogExercise } from '@/lib/db/catalog-view';
import type { RowsById } from '@/lib/store/stable-rows';

/** An exercise of the library in one language: of the catalog as the user has it, or the user's own. */
export type LibraryExercise = {
  readonly id: string;
  readonly type: ExerciseType;
  readonly muscleGroup: MuscleGroup | null;
  readonly name: string;
  /** The other names a search finds it by. */
  readonly synonyms: readonly string[];
};

/** The user's own exercises by id, as the store has them. */
export type OwnExercises = RowsById<Exercise>;
/** The user's edits of catalog exercises by the id of their row, as the store has them. */
export type CatalogEditsRows = RowsById<ExerciseEdits>;

/** The catalog exercises in the archive by the id of their row, as the store has them. */
export type ArchivedRows = RowsById<ArchivedExercise>;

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

const notArchived = madeOnce((catalog: Catalog) =>
  madeOnce((archived: ArchivedRows): Catalog => {
    const slugs = new Set(Object.values(archived).map(({ exerciseSlug }) => exerciseSlug));
    return slugs.size === 0 ? catalog : catalog.filter(({ slug }) => !slugs.has(slug));
  }),
);

/**
 * The catalog without the exercises in the archive: they are in no list, count, search or choice
 * (requirements 4.9). The one place that joins the two; the same object while both are.
 */
export const catalogOutsideArchive = (catalog: Catalog, archived: ArchivedRows): Catalog =>
  notArchived(catalog)(archived);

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

/**
 * An exercise of the catalog under the user's edits of it. A renamed one is found by its catalog name
 * too (requirements 4.3).
 */
const asListed = (
  entry: CatalogExercise,
  locale: Locale,
  edits?: ExerciseEdits,
): LibraryExercise => {
  const catalog = catalogFields(entry, locale);
  const { name, type, muscleGroup } = exerciseAsEdited(catalog, edits);
  const synonyms = entry.synonyms[locale];
  return {
    id: entry.slug,
    type,
    muscleGroup,
    name,
    synonyms: name === catalog.name ? synonyms : [catalog.name, ...synonyms],
  };
};

const ofCatalog = madeOnce((catalog: Catalog) =>
  perLocale(
    (locale): ById => new Map(catalog.map((entry) => [entry.slug, asListed(entry, locale)])),
  ),
);

/** The exercises of the catalog the user has a row of, as they are with it. */
const ofEdits = madeOnce((catalog: Catalog) =>
  madeOnce((edits: CatalogEditsRows) =>
    perLocale((locale): ById => {
      const rows = new Map(Object.values(edits).map((row) => [row.exerciseSlug, row]));
      return new Map(
        catalog.flatMap((entry) => {
          const row = rows.get(entry.slug);
          return row === undefined ? [] : [[entry.slug, asListed(entry, locale, row)]];
        }),
      );
    }),
  ),
);

const ofOwn = madeOnce(({ id, type, muscleGroup, name }: Exercise): LibraryExercise => ({
  id,
  type,
  muscleGroup,
  name,
  synonyms: [],
}));

const libraries = madeOnce((catalog: Catalog) =>
  madeOnce((own: OwnExercises) =>
    madeOnce((edits: CatalogEditsRows) =>
      perLocale((locale): Library => {
        const exercises = [
          ...new Map([...ofCatalog(catalog)(locale), ...ofEdits(catalog)(edits)(locale)]).values(),
          ...Object.values(own).map(ofOwn),
        ];
        return { exercises: exercises.sort((a, b) => compareNames(locale, a.name, b.name)) };
      }),
    ),
  ),
);

/** What a library is made of. */
export type LibrarySources = {
  readonly catalog: Catalog;
  readonly own: OwnExercises;
  readonly edits: CatalogEditsRows;
  readonly archived: ArchivedRows;
};

/** The library in a language, made once: the same object while its sources and the language are the same. */
export const libraryIn = (
  { catalog, own, edits, archived }: LibrarySources,
  locale: Locale,
): Library => libraries(catalogOutsideArchive(catalog, archived))(own)(edits)(locale);

/** One exercise of the library. */
export const exerciseIn = (
  { catalog, own, edits, archived }: LibrarySources,
  id: string,
  locale: Locale,
): LibraryExercise | undefined => {
  const row = own[id];
  if (row !== undefined) return ofOwn(row);
  const listed = catalogOutsideArchive(catalog, archived);
  return ofEdits(listed)(edits)(locale).get(id) ?? ofCatalog(listed)(locale).get(id);
};
