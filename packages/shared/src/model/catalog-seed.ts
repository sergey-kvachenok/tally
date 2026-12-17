import { z } from 'zod';

import { catalogSlugSchema, exerciseNameSchema } from './catalog';
import { EQUIPMENT, EXERCISE_TYPE, MUSCLE_GROUP } from './exercise-constants';

// Shape of one entry of supabase/seed/catalog.json, the human-edited source of the exercise
// catalog.

const localizedSchema = z.object({
  ru: exerciseNameSchema,
  en: exerciseNameSchema,
  pl: exerciseNameSchema,
});
const synonymsSchema = z.object({
  ru: z.array(exerciseNameSchema),
  en: z.array(exerciseNameSchema),
  pl: z.array(exerciseNameSchema),
});

const catalogSeedEntrySchema = z.object({
  slug: catalogSlugSchema,
  type: z.enum(EXERCISE_TYPE),
  equipment: z.enum(EQUIPMENT),
  primary: z.enum(MUSCLE_GROUP),
  secondary: z.array(z.enum(MUSCLE_GROUP)),
  names: localizedSchema,
  synonyms: synonymsSchema,
});

export const catalogSeedSchema = z.object({
  catalogVersion: z.int().positive(),
  exercises: z.array(catalogSeedEntrySchema),
});

export const CATALOG_SIZE_MIN = 100;
export const CATALOG_SIZE_MAX = 150;
