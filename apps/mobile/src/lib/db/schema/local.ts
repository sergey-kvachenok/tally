import { index, ownedTable, plainTable } from './ddl';

// Phone-only tables: the command outbox, cached server views (marked as cache), sync
// bookmarks, the device, and the user's settings / entitlements copies.
export const LOCAL_TABLES: readonly string[] = [
  // One row per device-side key: user_id, device_id, catalog_version, last_pull_at.
  plainTable(
    'sync_meta',
    `  key TEXT PRIMARY KEY,
  value TEXT NOT NULL`,
  ),
  plainTable(
    'user_settings',
    `  user_id TEXT PRIMARY KEY,
  display_unit TEXT NOT NULL,
  default_rest_sec INTEGER NOT NULL,
  progression_enabled INTEGER NOT NULL,
  sound_enabled INTEGER NOT NULL,
  vibration_enabled INTEGER NOT NULL,
  locale TEXT,
  theme TEXT NOT NULL,
  theme_mode TEXT NOT NULL,
  updated_at TEXT NOT NULL`,
  ),
  // Unconfirmed commands in clientTs order; the full envelope travels as JSON (audit shape).
  // Migration 3 adds `touched`.
  plainTable(
    'outbox',
    `  command_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  priority TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  envelope TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  refusal_reason TEXT`,
  ),
  // Snapshot of a server view row; refreshed online, shown as cache offline.
  plainTable(
    'view_cache',
    `  view_name TEXT NOT NULL,
  row_key TEXT NOT NULL,
  row TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (view_name, row_key)`,
  ),
  // Copy of v_user_entitlements for can(feature); grace of 7 days offline.
  plainTable(
    'entitlements_cache',
    `  feature_key TEXT PRIMARY KEY,
  valid_until TEXT,
  source TEXT NOT NULL,
  fetched_at TEXT NOT NULL`,
  ),
  index('outbox_order_idx', 'outbox', 'priority, client_ts'),
];

/** The epoch: the LWW clock of a settings row written before client_ts existed. */
const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

// Migration 2: user_settings gets the LWW clock every state row carries (server 0014). A
// row from version 1 starts at the epoch, so the first pull or command overwrites it.
export const LOCAL_TABLES_V2: readonly string[] = [
  `ALTER TABLE user_settings ADD COLUMN client_ts TEXT NOT NULL DEFAULT '${EPOCH_ISO}';`,
];

// Migration 3: the rows each outbox command wrote locally (JSON [{ table, id }]), so a
// refusal repairs them from the server. Refused rows from version 2 were already shown and
// cannot be repaired without it, so they go.
export const LOCAL_TABLES_V3: readonly string[] = [
  `ALTER TABLE outbox ADD COLUMN touched TEXT NOT NULL DEFAULT '[]';`,
  'DELETE FROM outbox WHERE refusal_reason IS NOT NULL;',
];

// Migration 4: server rows a pull or repair could not write, fetched again by id until they
// are (pull-deferred.ts).
export const LOCAL_TABLES_V4: readonly string[] = [
  `CREATE TABLE pull_deferred (
  table_name TEXT NOT NULL,
  id TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  PRIMARY KEY (table_name, id)
);`,
];

// Migration 5: other devices' commands applied through Realtime (applied-foreign.ts).
export const LOCAL_TABLES_V5: readonly string[] = [
  `CREATE TABLE applied_foreign (
  command_id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);`,
];

// Migration 6: an unreadable server copy of a deferred row is reported once.
export const LOCAL_TABLES_V6: readonly string[] = [
  'ALTER TABLE pull_deferred ADD COLUMN unreadable_reported INTEGER NOT NULL DEFAULT 0;',
];

// Migration 7: the active row of each workout and every value typed into it before "✓"
// (shared workoutDraftSchema). Phone-only: written by the local commands ActivateRow and
// SetDraft, never pulled or sent; it survives a restart of the app.
export const LOCAL_TABLES_V7: readonly string[] = [
  ownedTable(
    'workout_drafts',
    `  workout_exercise_id TEXT NOT NULL,
  set_id TEXT NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  seconds INTEGER,
  distance_m REAL,
  rpe REAL,
  input_unit TEXT,
  input_value REAL`,
  ),
];

// Migration 9: the overtime signal of a timed set (server 0048); null = no repeat.
export const LOCAL_TABLES_V9: readonly string[] = [
  'ALTER TABLE user_settings ADD COLUMN overtime_signal_sec INTEGER DEFAULT 10;',
];

// Migration 10: a skip has no reason (server 0049).
export const LOCAL_TABLES_V10: readonly string[] = [
  'ALTER TABLE workout_exercises DROP COLUMN skip_reason;',
];

// Migration 11: notes of a workout by its id (the projection reads them when a workout opens).
export const LOCAL_TABLES_V11: readonly string[] = [
  'CREATE INDEX IF NOT EXISTS notes_workout_idx ON notes (workout_id);',
];
