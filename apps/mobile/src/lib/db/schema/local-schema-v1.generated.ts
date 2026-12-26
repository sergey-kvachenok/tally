// Generated from the Zod row schemas. Never edit by hand.

export const LOCAL_SCHEMA_V1: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS user_settings (
  id TEXT NOT NULL PRIMARY KEY,
  locale TEXT NOT NULL,
  theme TEXT NOT NULL,
  theme_mode TEXT NOT NULL,
  timer_signal TEXT NOT NULL,
  weight_unit TEXT NOT NULL,
  distance_unit TEXT NOT NULL,
  rest_timer_enabled INTEGER NOT NULL,
  default_rest_sec INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS own_groups (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS group_places (
  id TEXT NOT NULL PRIMARY KEY,
  muscle_group TEXT,
  own_group_id TEXT,
  position INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS archived_groups (
  id TEXT NOT NULL PRIMARY KEY,
  muscle_group TEXT,
  own_group_id TEXT
);`,
  `CREATE TABLE IF NOT EXISTS exercises (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  muscle_group TEXT,
  own_group_id TEXT,
  records_distance INTEGER NOT NULL,
  records_time INTEGER NOT NULL,
  records_reps INTEGER NOT NULL,
  equipment TEXT,
  own_equipment TEXT,
  uses_own_equipment INTEGER NOT NULL,
  weight_unit TEXT,
  weight_step REAL,
  own_weight_step REAL,
  uses_own_weight_step INTEGER NOT NULL,
  weight_step_unit TEXT,
  distance_unit TEXT,
  timer_mode TEXT,
  rest_sec INTEGER,
  note TEXT
);`,
  `CREATE TABLE IF NOT EXISTS exercise_sets (
  id TEXT NOT NULL PRIMARY KEY,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight REAL,
  weight_unit TEXT,
  distance REAL,
  distance_unit TEXT,
  reps INTEGER,
  time_sec INTEGER,
  is_customized INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS exercise_edits (
  id TEXT NOT NULL PRIMARY KEY,
  exercise_slug TEXT NOT NULL,
  name TEXT,
  type TEXT,
  muscle_group TEXT,
  own_group_id TEXT,
  changes_group INTEGER NOT NULL,
  records_distance INTEGER NOT NULL,
  records_time INTEGER NOT NULL,
  records_reps INTEGER NOT NULL,
  equipment TEXT,
  own_equipment TEXT,
  uses_own_equipment INTEGER NOT NULL,
  weight_unit TEXT,
  weight_step REAL,
  own_weight_step REAL,
  uses_own_weight_step INTEGER NOT NULL,
  weight_step_unit TEXT,
  distance_unit TEXT,
  timer_mode TEXT,
  rest_sec INTEGER,
  note TEXT,
  changes_equipment INTEGER NOT NULL,
  changes_cardio_fields INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS exercise_edit_sets (
  id TEXT NOT NULL PRIMARY KEY,
  edits_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight REAL,
  weight_unit TEXT,
  distance REAL,
  distance_unit TEXT,
  reps INTEGER,
  time_sec INTEGER,
  is_customized INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS archived_exercises (
  id TEXT NOT NULL PRIMARY KEY,
  exercise_slug TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS workouts (
  id TEXT NOT NULL PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT
);`,
  `CREATE TABLE IF NOT EXISTS workout_exercises (
  id TEXT NOT NULL PRIMARY KEY,
  workout_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  exercise_slug TEXT,
  exercise_id TEXT,
  type TEXT NOT NULL,
  records_distance INTEGER NOT NULL,
  records_time INTEGER NOT NULL,
  records_reps INTEGER NOT NULL,
  weight_unit TEXT NOT NULL,
  distance_unit TEXT NOT NULL,
  weight_step REAL NOT NULL,
  own_weight_step REAL,
  uses_own_weight_step INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS workout_sets (
  id TEXT NOT NULL PRIMARY KEY,
  workout_exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight REAL,
  distance REAL,
  reps INTEGER,
  time_sec INTEGER,
  done_at TEXT
);`,
  `CREATE TABLE IF NOT EXISTS catalog_exercises (
  slug TEXT NOT NULL PRIMARY KEY,
  type TEXT NOT NULL,
  equipment TEXT,
  muscle_group TEXT,
  records_distance INTEGER NOT NULL,
  records_time INTEGER NOT NULL,
  records_reps INTEGER NOT NULL,
  is_retired INTEGER NOT NULL,
  catalog_version INTEGER NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS catalog_exercise_names (
  exercise_slug TEXT NOT NULL,
  locale TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (exercise_slug, locale)
);`,
  `CREATE TABLE IF NOT EXISTS catalog_exercise_synonyms (
  exercise_slug TEXT NOT NULL,
  locale TEXT NOT NULL,
  synonym TEXT NOT NULL,
  PRIMARY KEY (exercise_slug, locale, synonym)
);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS group_places_muscle_group_key ON group_places (muscle_group);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS group_places_own_group_id_key ON group_places (own_group_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS archived_groups_muscle_group_key ON archived_groups (muscle_group);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS archived_groups_own_group_id_key ON archived_groups (own_group_id);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS exercise_edits_exercise_slug_key ON exercise_edits (exercise_slug);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS archived_exercises_exercise_slug_key ON archived_exercises (exercise_slug);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS workouts_active_idx ON workouts ((1)) WHERE finished_at IS NULL;`,
];
