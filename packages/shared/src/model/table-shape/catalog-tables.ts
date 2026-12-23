import { z } from 'zod';

import { cardioFlagsShape } from '../cardio-fields';
import { type Locale, LOCALES } from '../constants';
import { EQUIPMENT, EXERCISE_TYPE, MUSCLE_GROUP } from '../exercise-constants';
import { snakeOf } from './column-case';

// The tables of the exercise catalog, the same on the server and on the phone: per table the schema
// of its stored row and the fields of its key, and which tables belong to an exercise. Both databases' tables are generated from here. What a
// text may hold (its form, its length) and which fields an exercise of each type has are the source's
// rules (catalogSeedSchema): every row is made from a parsed source (catalogRowsOf).

export const CATALOG_TABLE = {
  Exercises: 'catalog_exercises',
  Names: 'catalog_exercise_names',
  Synonyms: 'catalog_exercise_synonyms',
} as const;
export type CatalogTableName = (typeof CATALOG_TABLE)[keyof typeof CATALOG_TABLE];

const tableOf = <S extends z.ZodRawShape, const K extends readonly (keyof S & string)[]>(
  schema: z.ZodObject<S>,
  key: K,
) => ({ schema, key });

export const catalogExerciseRowSchema = z.object({
  slug: z.string(),
  type: z.enum(EXERCISE_TYPE),
  /** Null: not specified, or a type that has none. */
  equipment: z.enum(EQUIPMENT).nullable(),
  /** Null: cardio. */
  muscleGroup: z.enum(MUSCLE_GROUP).nullable(),
  /** What a cardio exercise records by default; none of them on the other types. */
  ...cardioFlagsShape,
  /** Taken out of the catalog: kept, since what the user recorded names it. */
  isRetired: z.boolean(),
  /** The catalog version that last changed the exercise, its names or its synonyms. */
  catalogVersion: z.int32(),
});

/** What the catalog says of an exercise, without when it was loaded; its texts are rows of their own. */
export const catalogEntrySchema = catalogExerciseRowSchema.omit({
  isRetired: true,
  catalogVersion: true,
});
export type CatalogEntry = z.infer<typeof catalogEntrySchema> & {
  readonly names: Readonly<Record<Locale, string>>;
};

export const catalogNameRowSchema = z.object({
  exerciseSlug: z.string(),
  locale: z.enum(LOCALES),
  name: z.string(),
});

export const catalogSynonymRowSchema = z.object({
  exerciseSlug: z.string(),
  locale: z.enum(LOCALES),
  synonym: z.string(),
});

export const CATALOG_TABLES = {
  [CATALOG_TABLE.Exercises]: tableOf(catalogExerciseRowSchema, ['slug']),
  [CATALOG_TABLE.Names]: tableOf(catalogNameRowSchema, ['exerciseSlug', 'locale']),
  [CATALOG_TABLE.Synonyms]: tableOf(catalogSynonymRowSchema, ['exerciseSlug', 'locale', 'synonym']),
} as const;

/** The tables whose rows belong to an exercise: they are written, read and replaced with it. */
export type CatalogChildName = Exclude<CatalogTableName, typeof CATALOG_TABLE.Exercises>;

/** Per child table, the field that names the exercise by its slug. */
const EXERCISE_FIELD = {
  [CATALOG_TABLE.Names]: 'exerciseSlug',
  [CATALOG_TABLE.Synonyms]: 'exerciseSlug',
} as const satisfies {
  readonly [T in CatalogChildName]: keyof (typeof CATALOG_TABLES)[T]['schema']['shape'];
};

export const CATALOG_CHILDREN = (Object.keys(EXERCISE_FIELD) as CatalogChildName[]).map(
  (table) => ({
    table,
    slugField: EXERCISE_FIELD[table],
    slugColumn: snakeOf(EXERCISE_FIELD[table]),
  }),
);

/** The rows of the catalog, per table. */
export type CatalogRows = {
  readonly [T in CatalogTableName]: readonly z.infer<(typeof CATALOG_TABLES)[T]['schema']>[];
};
