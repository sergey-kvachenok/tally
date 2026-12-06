import { index, ownedTable, plainTable } from './ddl';

// Library mirror (0004): user exercises over the catalog, muscle overrides, merges.
export const LIBRARY_TABLES: readonly string[] = [
  ownedTable(
    'user_exercises',
    `  catalog_id TEXT REFERENCES catalog_exercises (id),
  name TEXT,
  type TEXT NOT NULL,
  equipment TEXT,
  step_kg REAL NOT NULL,
  step_lb REAL NOT NULL,
  display_unit TEXT,
  per_side INTEGER NOT NULL DEFAULT 0,
  progression_enabled INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  merged_into TEXT REFERENCES user_exercises (id)`,
  ),
  plainTable(
    'user_exercise_muscles',
    `  exercise_id TEXT NOT NULL REFERENCES user_exercises (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  muscle TEXT NOT NULL,
  role TEXT NOT NULL,
  PRIMARY KEY (exercise_id, muscle)`,
  ),
  ownedTable(
    'exercise_merges',
    `  from_exercise_id TEXT NOT NULL REFERENCES user_exercises (id) ON DELETE CASCADE,
  into_exercise_id TEXT NOT NULL REFERENCES user_exercises (id) ON DELETE CASCADE,
  merged_at TEXT NOT NULL,
  undone_at TEXT`,
  ),
  index('user_exercises_catalog_idx', 'user_exercises', 'catalog_id'),
];
