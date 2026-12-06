import { index, ownedImmutableTable, ownedTable, plainTable } from './ddl';

// Template mirror (0005): templates, versions, superset groups, exercises per version.
export const TEMPLATE_TABLES: readonly string[] = [
  ownedTable(
    'templates',
    `  name TEXT NOT NULL,
  default_rest_sec INTEGER,
  note TEXT,
  archived_at TEXT,
  current_version_id TEXT`,
  ),
  ownedImmutableTable(
    'template_versions',
    `  template_id TEXT NOT NULL REFERENCES templates (id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  default_rest_sec INTEGER,
  note TEXT,
  UNIQUE (template_id, version_no)`,
  ),
  plainTable(
    'template_superset_groups',
    `  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  version_id TEXT NOT NULL REFERENCES template_versions (id) ON DELETE CASCADE,
  rounds INTEGER NOT NULL,
  inner_rest_sec INTEGER NOT NULL DEFAULT 0,
  rest_after_round_sec INTEGER`,
  ),
  plainTable(
    'template_exercises',
    `  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  version_id TEXT NOT NULL REFERENCES template_versions (id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES user_exercises (id),
  position INTEGER NOT NULL,
  work_sets INTEGER NOT NULL,
  target_reps_min INTEGER,
  target_reps_max INTEGER,
  target_seconds INTEGER,
  warmup_sets INTEGER NOT NULL DEFAULT 0,
  rest_sec INTEGER,
  superset_group_id TEXT REFERENCES template_superset_groups (id) ON DELETE SET NULL,
  note TEXT,
  UNIQUE (version_id, position)`,
  ),
  index('template_exercises_version_idx', 'template_exercises', 'version_id, position'),
];
