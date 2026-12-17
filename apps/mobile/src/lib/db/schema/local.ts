import { index, plainTable } from './ddl';

/** The order the outbox is sent in: clientTs, then command id (its index follows it). */
export const OUTBOX_SEND_ORDER = 'client_ts, command_id';

// The phone's tables: the device-side keys, the user's settings and the command outbox.
export const LOCAL_TABLES: readonly string[] = [
  // One row per device-side key: user_id, device_id.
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
  // Unconfirmed commands; the full envelope travels as JSON (audit shape). A rule refusal
  // marks a command with its reason instead of removing it.
  plainTable(
    'outbox',
    `  command_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  client_ts TEXT NOT NULL,
  envelope TEXT NOT NULL,
  refusal_reason TEXT`,
  ),
  index('outbox_order_idx', 'outbox', OUTBOX_SEND_ORDER),
];
