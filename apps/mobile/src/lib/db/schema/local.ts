import { index, plainTable } from './ddl';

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
