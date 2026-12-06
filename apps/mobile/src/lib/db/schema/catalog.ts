import { index, plainTable } from './ddl';

// Catalog mirror (0003): pulled by catalog_version; names, synonyms and muscles per row.
export const CATALOG_TABLES: readonly string[] = [
  plainTable(
    'catalog_exercises',
    `  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  equipment TEXT NOT NULL,
  default_step_kg REAL NOT NULL,
  default_step_lb REAL NOT NULL,
  catalog_version INTEGER NOT NULL,
  retired_at TEXT`,
  ),
  plainTable(
    'catalog_exercise_names',
    `  exercise_id TEXT NOT NULL REFERENCES catalog_exercises (id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (exercise_id, locale)`,
  ),
  plainTable(
    'catalog_exercise_synonyms',
    `  exercise_id TEXT NOT NULL REFERENCES catalog_exercises (id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  synonym TEXT NOT NULL,
  PRIMARY KEY (exercise_id, locale, synonym)`,
  ),
  plainTable(
    'catalog_exercise_muscles',
    `  exercise_id TEXT NOT NULL REFERENCES catalog_exercises (id) ON DELETE CASCADE,
  muscle TEXT NOT NULL,
  role TEXT NOT NULL,
  PRIMARY KEY (exercise_id, muscle)`,
  ),
  index('catalog_exercise_names_name_idx', 'catalog_exercise_names', 'locale, name'),
];
