// Generated from the Zod row schemas. Never edit by hand.

export const LOCAL_SCHEMA_V1: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT NOT NULL PRIMARY KEY,
  value TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT NOT NULL PRIMARY KEY,
  locale TEXT NOT NULL,
  theme TEXT NOT NULL,
  theme_mode TEXT NOT NULL,
  timer_signal TEXT NOT NULL,
  weight_unit TEXT NOT NULL,
  distance_unit TEXT NOT NULL,
  rest_timer_enabled INTEGER NOT NULL,
  default_rest_sec INTEGER NOT NULL,
  client_ts TEXT NOT NULL,
  updated_at TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS exercises (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  muscle_group TEXT,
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
  workout_count INTEGER NOT NULL,
  client_ts TEXT NOT NULL,
  updated_at TEXT NOT NULL
);`,
  `CREATE TABLE IF NOT EXISTS exercise_sets (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight REAL,
  weight_unit TEXT,
  distance REAL,
  distance_unit TEXT,
  reps INTEGER,
  time_sec INTEGER,
  is_customized INTEGER NOT NULL,
  client_ts TEXT NOT NULL,
  updated_at TEXT NOT NULL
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
  `CREATE TABLE IF NOT EXISTS outbox (
  command_id TEXT NOT NULL PRIMARY KEY,
  kind TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  seq INTEGER NOT NULL,
  envelope TEXT NOT NULL,
  refusal_reason TEXT
);`,
  `CREATE INDEX IF NOT EXISTS outbox_order_idx ON outbox (client_ts, seq);`,
];
