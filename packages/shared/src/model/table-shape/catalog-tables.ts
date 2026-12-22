import { z } from 'zod';

import { LOCALES } from '../constants';
import { EQUIPMENT, EXERCISE_TYPE, MUSCLE_GROUP } from '../exercise-constants';

// The tables of the exercise catalog, the same on the server and on the phone: per table the schema
// of its stored row and the fields of its key. Both databases' tables are generated from here. What a
// text may hold (its form, its length) and which fields an exercise of each type has are the source's
// rules (catalogSeedSchema): every row is made from a parsed source (catalogRowsOf).

export const CATALOG_TABLE = {
  Exercises: 'catalog_exercises',
  Names: 'catalog_exercise_names',
  Synonyms: 'catalog_exercise_synonyms',
} as const;
export type CatalogTableName = (typeof CATALOG_TABLE)[keyof typeof CATALOG_TABLE];

const tableOf = <S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
  key: readonly (keyof S & string)[],
) => ({ schema, key });

export const catalogExerciseRowSchema = z.object({
  slug: z.string(),
  type: z.enum(EXERCISE_TYPE),
  /** Null: not specified, or a type that has none. */
  equipment: z.enum(EQUIPMENT).nullable(),
  /** Null: cardio. */
  muscleGroup: z.enum(MUSCLE_GROUP).nullable(),
  /** What a cardio exercise records by default; none of them on the other types. */
  recordsDistance: z.boolean(),
  recordsTime: z.boolean(),
  recordsReps: z.boolean(),
  /** Taken out of the catalog: kept, since what the user recorded names it. */
  isRetired: z.boolean(),
  /** The catalog version that last changed the exercise, its names or its synonyms. */
  catalogVersion: z.int32(),
});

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

/** The rows of the catalog, per table. */
export type CatalogRows = {
  readonly [T in CatalogTableName]: readonly z.infer<(typeof CATALOG_TABLES)[T]['schema']>[];
};
