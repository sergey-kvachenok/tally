import { z } from 'zod';

import { catalogSlugSchema, exerciseNameSchema } from './catalog';
import { type Locale, LOCALES } from './constants';
import {
  CARDIO_FIELD,
  EQUIPMENT,
  EQUIPMENT_TYPE,
  EXERCISE_TYPE,
  MUSCLE_GROUP,
} from './exercise-constants';

// Shape of packages/shared/src/catalog/catalog.json, the human-edited source of the exercise catalog. What an
// entry of each type may hold (requirements 2.1–2.3) is decided here and nowhere else: the rows of
// the database and of the phone are made from a parsed source.

const DUPLICATE_MESSAGE = 'duplicate';

export const hasNoDuplicates = (values: readonly string[]): boolean =>
  new Set(values).size === values.length;

/** One value in every language of the app: a missing or unknown language is refused. */
const inEveryLocale = <S extends z.ZodType>(value: S) =>
  z.strictObject(Object.fromEntries(LOCALES.map((locale) => [locale, value])) as Record<Locale, S>);

const commonShape = {
  slug: catalogSlugSchema,
  /** Taken out of the catalog; the entry stays, since what the user recorded names it. */
  isRetired: z.literal(true).optional(),
  names: inEveryLocale(exerciseNameSchema),
  /** What the search finds the exercise by besides its name; their order says nothing. */
  synonyms: inEveryLocale(
    z.array(exerciseNameSchema).refine(hasNoDuplicates, { error: DUPLICATE_MESSAGE }),
  ),
};
const muscleGroupShape = { muscleGroup: z.enum(MUSCLE_GROUP) };

const TYPES_WITH_EQUIPMENT = Object.keys(EQUIPMENT_TYPE) as (keyof typeof EQUIPMENT_TYPE)[];

const catalogEntrySchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...commonShape,
    ...muscleGroupShape,
    type: z.enum(EQUIPMENT_TYPE),
    /** Null: not specified. */
    equipment: z.enum(EQUIPMENT).nullable(),
  }),
  z.strictObject({
    ...commonShape,
    ...muscleGroupShape,
    type: z.enum(EXERCISE_TYPE).exclude(['Cardio', ...TYPES_WITH_EQUIPMENT]),
  }),
  z.strictObject({
    ...commonShape,
    type: z.literal(EXERCISE_TYPE.Cardio),
    /** What an entry records until the user chooses otherwise. */
    cardioFields: z
      .array(z.enum(CARDIO_FIELD))
      .min(1)
      .refine(hasNoDuplicates, { error: DUPLICATE_MESSAGE }),
  }),
]);

export const catalogSeedSchema = z.strictObject({
  catalogVersion: z.int32().positive(),
  exercises: z
    .array(catalogEntrySchema)
    .min(1)
    .refine((entries) => hasNoDuplicates(entries.map((entry) => entry.slug)), {
      error: DUPLICATE_MESSAGE,
    }),
});
export type CatalogSeed = z.infer<typeof catalogSeedSchema>;
