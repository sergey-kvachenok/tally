import {
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogEntry,
  catalogEntrySchema,
  catalogExerciseRowSchema,
  type Locale,
  LOCALES,
} from '@tally/shared/model';
import type { z } from 'zod';

// The catalog as the screens use it, in memory: every exercise that is not retired, with its names and
// synonyms in every language, so that a change of the language reads nothing.

export type CatalogExercise = CatalogEntry & {
  readonly synonyms: Readonly<Record<Locale, readonly string[]>>;
};
export type Catalog = readonly CatalogExercise[];

/** Per table, the fields a catalog in memory is made from. */
export const CATALOG_VIEW_SCHEMAS = {
  [CATALOG_TABLE.Exercises]: catalogExerciseRowSchema.omit({ catalogVersion: true }),
  [CATALOG_TABLE.Names]: CATALOG_TABLES[CATALOG_TABLE.Names].schema,
  [CATALOG_TABLE.Synonyms]: CATALOG_TABLES[CATALOG_TABLE.Synonyms].schema,
} as const;

type CatalogViewRows = {
  readonly [T in keyof typeof CATALOG_VIEW_SCHEMAS]: readonly z.infer<
    (typeof CATALOG_VIEW_SCHEMAS)[T]
  >[];
};

/** The texts of one table: exercise → language → texts. */
type Texts = Map<string, Map<Locale, string[]>>;

const textsOf = <R extends { readonly exerciseSlug: string; readonly locale: Locale }>(
  rows: readonly R[],
  textOf: (row: R) => string,
): Texts => {
  const texts: Texts = new Map();
  for (const row of rows) {
    const ofExercise = texts.get(row.exerciseSlug) ?? new Map<Locale, string[]>();
    texts.set(row.exerciseSlug, ofExercise);
    ofExercise.set(row.locale, [...(ofExercise.get(row.locale) ?? []), textOf(row)]);
  }
  return texts;
};

const inEveryLocale = <T>(valueOf: (locale: Locale) => T): Readonly<Record<Locale, T>> =>
  Object.fromEntries(LOCALES.map((locale) => [locale, valueOf(locale)])) as Record<Locale, T>;

/** Puts the rows together; names and synonyms of an exercise that is not among them are left out. */
export const catalogOf = (rows: CatalogViewRows): Catalog => {
  const names = textsOf(rows[CATALOG_TABLE.Names], (row) => row.name);
  const synonyms = textsOf(rows[CATALOG_TABLE.Synonyms], (row) => row.synonym);
  return rows[CATALOG_TABLE.Exercises].map((exercise) => ({
    ...catalogEntrySchema.parse(exercise),
    names: inEveryLocale((locale) => {
      const name = names.get(exercise.slug)?.get(locale)?.[0];
      // Both writers of the catalog take only whole exercises.
      if (name === undefined)
        throw new Error(`the catalog has no ${locale} name of ${exercise.slug}`);
      return name;
    }),
    synonyms: inEveryLocale((locale) => synonyms.get(exercise.slug)?.get(locale) ?? []),
  }));
};

/** The catalog the screens show: a retired exercise is not in it. */
export const shownCatalogOf = (rows: CatalogViewRows): Catalog =>
  catalogOf({
    ...rows,
    [CATALOG_TABLE.Exercises]: rows[CATALOG_TABLE.Exercises].filter(({ isRetired }) => !isRetired),
  });
