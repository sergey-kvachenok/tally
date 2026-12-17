import { index, plainTable } from './ddl';

// The phone's tables: sync bookmarks and the device, the user's settings, the command outbox
// and the server rows a pull or a discard could not write yet.
export const LOCAL_TABLES: readonly string[] = [
  // One row per device-side key: user_id, device_id, pull bookmarks.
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
  overtime_signal_sec INTEGER DEFAULT 10,
  locale TEXT,
  theme TEXT NOT NULL,
  theme_mode TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  client_ts TEXT NOT NULL`,
  ),
  // Unconfirmed commands in clientTs order; the full envelope travels as JSON (audit shape),
  // `touched` names the rows its local apply wrote (JSON [{ table, id }]).
  plainTable(
    'outbox',
    `  command_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  priority TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  envelope TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  refusal_reason TEXT,
  touched TEXT NOT NULL DEFAULT '[]'`,
  ),
  index('outbox_order_idx', 'outbox', 'priority, client_ts'),
  // Server rows a pull or repair could not write, fetched again by id until they are
  // (pull-deferred.ts); an unreadable copy is reported once.
  plainTable(
    'pull_deferred',
    `  table_name TEXT NOT NULL,
  id TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  unreadable_reported INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (table_name, id)`,
  ),
];
