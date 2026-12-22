import type { LocalDb } from '../local-db';

// Tests only: the stored catalog in a form a test can spell, by slug: the version an exercise came
// with, whether it is retired, its Russian name and every synonym.

type StoredExercise = {
  readonly version: number;
  readonly isRetired: boolean;
  readonly ru: string;
  readonly synonyms: readonly string[];
};

export const storedCatalog = (db: LocalDb): Readonly<Record<string, StoredExercise>> => {
  const synonyms = db.all('SELECT * FROM catalog_exercise_synonyms ORDER BY locale, synonym');
  const rows = db.all(
    `SELECT e.*, n.name FROM catalog_exercises e
     JOIN catalog_exercise_names n ON n.exercise_slug = e.slug AND n.locale = 'ru' ORDER BY e.slug`,
  );
  return Object.fromEntries(
    rows.map((row) => [
      String(row.slug),
      {
        version: Number(row.catalog_version),
        isRetired: row.is_retired === 1,
        ru: String(row.name),
        synonyms: synonyms
          .filter((synonym) => synonym.exercise_slug === row.slug)
          .map((synonym) => String(synonym.synonym)),
      },
    ]),
  );
};
