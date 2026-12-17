import { index, plainTable } from './ddl';

/** The outbox table and its columns, each name spelled once: its DDL and its queries use these. */
export const OUTBOX_TABLE = 'outbox';
export const OUTBOX_COLUMN = {
  CommandId: 'command_id',
  Kind: 'kind',
  ClientTs: 'client_ts',
  Envelope: 'envelope',
  RefusalReason: 'refusal_reason',
} as const;

const C = OUTBOX_COLUMN;

/** The order the outbox is sent in: clientTs, then command id (its index follows it). */
export const OUTBOX_SEND_ORDER = `${C.ClientTs}, ${C.CommandId}`;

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
    OUTBOX_TABLE,
    `  ${C.CommandId} TEXT PRIMARY KEY,
  ${C.Kind} TEXT NOT NULL,
  ${C.ClientTs} TEXT NOT NULL,
  ${C.Envelope} TEXT NOT NULL,
  ${C.RefusalReason} TEXT`,
  ),
  index('outbox_order_idx', OUTBOX_TABLE, OUTBOX_SEND_ORDER),
];
