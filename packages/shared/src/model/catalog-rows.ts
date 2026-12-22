import type { CatalogSeed } from './catalog-seed';
import { LOCALES } from './constants';
import { CARDIO_FIELD, EXERCISE_TYPE } from './exercise-constants';
import { CATALOG_TABLE, type CatalogRows } from './table-shape/catalog-tables';

/**
 * The rows of a parsed catalog source, each stamped with the version of the source: what the server's
 * loader compares its tables with, and what the phone stores of the copy it ships with.
 */
export const catalogRowsOf = ({ catalogVersion, exercises }: CatalogSeed): CatalogRows => ({
  [CATALOG_TABLE.Exercises]: exercises.map((entry) => {
    const recorded = entry.type === EXERCISE_TYPE.Cardio ? entry.cardioFields : [];
    return {
      slug: entry.slug,
      type: entry.type,
      equipment: entry.type === EXERCISE_TYPE.WeightReps ? entry.equipment : null,
      muscleGroup: entry.type === EXERCISE_TYPE.Cardio ? null : entry.muscleGroup,
      recordsDistance: recorded.includes(CARDIO_FIELD.Distance),
      recordsTime: recorded.includes(CARDIO_FIELD.Time),
      recordsReps: recorded.includes(CARDIO_FIELD.Reps),
      isRetired: false,
      catalogVersion,
    };
  }),
  [CATALOG_TABLE.Names]: exercises.flatMap(({ slug, names }) =>
    LOCALES.map((locale) => ({ exerciseSlug: slug, locale, name: names[locale] })),
  ),
  [CATALOG_TABLE.Synonyms]: exercises.flatMap(({ slug, synonyms }) =>
    LOCALES.flatMap((locale) =>
      synonyms[locale].map((synonym) => ({ exerciseSlug: slug, locale, synonym })),
    ),
  ),
});
