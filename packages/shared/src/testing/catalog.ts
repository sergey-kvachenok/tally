import { type CatalogSeed, catalogSeedSchema } from '../model/catalog-seed';

// Small catalogs for the tests of its load and its delivery: one entry with a group and no equipment
// given, one of the type time and one cardio, and a source of any of them at any version.

/** Weight × reps, equipment not specified. */
export const SQUAT = {
  slug: 'squat',
  type: 'weight_reps',
  equipment: null,
  muscleGroup: 'quads',
  names: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' },
  synonyms: { ru: [], en: ["farmer's squat"], pl: [] },
} as const;

export const PLANK = {
  slug: 'plank',
  type: 'time',
  muscleGroup: 'core',
  names: { ru: 'Планка', en: 'Plank', pl: 'Deska' },
  synonyms: { ru: ['планка на локтях'], en: [], pl: [] },
} as const;

/** Cardio that records time and reps. */
export const JUMP_ROPE = {
  slug: 'jump-rope',
  type: 'cardio',
  cardioFields: ['time', 'reps'],
  names: { ru: 'Скакалка', en: 'Jump rope', pl: 'Skakanka' },
  synonyms: { ru: [], en: [], pl: [] },
} as const;

/** A valid catalog source of `exercises` at `catalogVersion`. */
export const makeCatalog = (catalogVersion: number, ...exercises: readonly object[]): CatalogSeed =>
  catalogSeedSchema.parse({ catalogVersion, exercises });
