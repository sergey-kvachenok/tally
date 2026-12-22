import { type CatalogSeed, catalogSeedSchema } from '../model/catalog-seed';

// Small catalogs for the tests of its load and its delivery: weight × reps
// with and without equipment, one entry of the type time and two of cardio, and a source of any of them at any version.

/** Weight × reps, equipment not specified. */
export const SQUAT = {
  slug: 'squat',
  type: 'weight_reps',
  equipment: null,
  muscleGroup: 'quads',
  names: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' },
  synonyms: { ru: [], en: ["farmer's squat"], pl: [] },
} as const;

export const DEADLIFT = {
  slug: 'deadlift',
  type: 'weight_reps',
  equipment: 'barbell',
  muscleGroup: 'hamstrings',
  names: { ru: 'Становая тяга', en: 'Deadlift', pl: 'Martwy ciąg' },
  synonyms: { ru: [], en: [], pl: [] },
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

/** Cardio that records the distance only. */
export const CYCLING = {
  slug: 'cycling',
  type: 'cardio',
  cardioFields: ['distance'],
  names: { ru: 'Велосипед', en: 'Cycling', pl: 'Rower' },
  synonyms: { ru: [], en: [], pl: [] },
} as const;

/** A valid catalog source of `exercises` at `catalogVersion`. */
export const makeCatalog = (catalogVersion: number, ...exercises: readonly object[]): CatalogSeed =>
  catalogSeedSchema.parse({ catalogVersion, exercises });
