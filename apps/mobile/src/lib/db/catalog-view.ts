import {
  CATALOG_TABLE,
  CATALOG_TABLES,
  catalogExerciseRowSchema,
  type CatalogRows,
  type Locale,
  LOCALES,
} from '@tally/shared/model';
import type { z } from 'zod';

// The catalog as the screens use it, in memory: every exercise that is not retired, with its names and
// synonyms in every language, so that a change of the language reads nothing.

export type CatalogExercise = z.infer<typeof shownExerciseSchema> & {
  readonly names: Readonly<Record<Locale, string>>;
  readonly synonyms: Readonly<Record<Locale, readonly string[]>>;
};
export type Catalog = readonly CatalogExercise[];

/** What the screens show of an exercise's own row. */
const shownExerciseSchema = catalogExerciseRowSchema.pick({
  slug: true,
  type: true,
  muscleGroup: true,
});

/** Per table, the fields a catalog in memory is made from. */
export const CATALOG_VIEW_SCHEMAS = {
  [CATALOG_TABLE.Exercises]: shownExerciseSchema,
  [CATALOG_TABLE.Names]: CATALOG_TABLES[CATALOG_TABLE.Names].schema,
  [CATALOG_TABLE.Synonyms]: CATALOG_TABLES[CATALOG_TABLE.Synonyms].schema,
} as const;

type CatalogViewRows = Pick<
  CatalogRows,
  typeof CATALOG_TABLE.Names | typeof CATALOG_TABLE.Synonyms
> & {
  readonly [CATALOG_TABLE.Exercises]: readonly z.infer<typeof shownExerciseSchema>[];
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
  return rows[CATALOG_TABLE.Exercises].map(({ slug, type, muscleGroup }) => ({
    slug,
    type,
    muscleGroup,
    names: inEveryLocale((locale) => {
      const name = names.get(slug)?.get(locale)?.[0];
      // Both writers of the catalog take only whole exercises.
      if (name === undefined) throw new Error(`the catalog has no ${locale} name of ${slug}`);
      return name;
    }),
    synonyms: inEveryLocale((locale) => synonyms.get(slug)?.get(locale) ?? []),
  }));
};
