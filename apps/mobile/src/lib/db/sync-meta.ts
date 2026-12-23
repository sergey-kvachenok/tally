import { columnNamesOf } from '@tally/shared/model';
import { z } from 'zod';

import type { LocalDb } from './local-db';

// Device-side keys in sync_meta (one row per key): the phone's user, or the provisional owner of its
// rows while it has none (never both: sync/rebind-owner.ts), its device id, the last
// outbox sequence number handed out (outbox.ts) and the last clientTs issued (client-ts.ts), which
// outlive the rows that carried them, and the registration's state (sync/registration.ts): the first settings row it is seeded with, the user
// it succeeded for, and whether the server asked for it again.

export const SYNC_META_KEY = {
  UserId: 'user_id',
  ProvisionalOwnerId: 'provisional_owner_id',
  DeviceId: 'device_id',
  OutboxSeq: 'outbox_seq',
  LastClientTs: 'last_client_ts',
  FirstSettingsRow: 'first_settings_row',
  RegisteredUserId: 'registered_user_id',
  ReregisterNeeded: 'reregister_needed',
} as const;
type SyncMetaKey = (typeof SYNC_META_KEY)[keyof typeof SYNC_META_KEY];

export const SYNC_META_TABLE = 'sync_meta';

/** The owner of the table's shape: its DDL is generated from it. */
export const syncMetaRowSchema = z.object({ key: z.enum(SYNC_META_KEY), value: z.string() });

const C = columnNamesOf(syncMetaRowSchema);

/** The first number a counter gives. */
const FIRST_COUNT = 1;

export const readSyncMeta = (db: LocalDb, key: SyncMetaKey): string | null => {
  const value = db.all(`SELECT ${C.value} FROM ${SYNC_META_TABLE} WHERE ${C.key} = ?`, [key])[0]?.[
    C.value
  ];
  return typeof value === 'string' ? value : null;
};

export const writeSyncMeta = (db: LocalDb, key: SyncMetaKey, value: string): void => {
  db.run(
    `INSERT INTO ${SYNC_META_TABLE} (${C.key}, ${C.value}) VALUES (?, ?)
     ON CONFLICT (${C.key}) DO UPDATE SET ${C.value} = excluded.${C.value}`,
    [key, value],
  );
};

export const deleteSyncMeta = (db: LocalDb, key: SyncMetaKey): void => {
  db.run(`DELETE FROM ${SYNC_META_TABLE} WHERE ${C.key} = ?`, [key]);
};

/** The stored value, or the one `create` makes, stored once and kept forever after. */
export const ensureSyncMeta = (db: LocalDb, key: SyncMetaKey, create: () => string): string => {
  const known = readSyncMeta(db, key);
  if (known !== null) return known;
  const value = create();
  writeSyncMeta(db, key, value);
  return value;
};

/**
 * The counter under `key`, one more than the last it gave (1 at first), in one statement. A
 * transaction that rolls back takes its number back with it; no committed row ever held it.
 */
export const nextSyncMetaCount = (db: LocalDb, key: SyncMetaKey): number => {
  const [row] = db.all(
    `INSERT INTO ${SYNC_META_TABLE} (${C.key}, ${C.value}) VALUES (?, ?)
     ON CONFLICT (${C.key}) DO UPDATE SET ${C.value} = CAST(${C.value} AS INTEGER) + 1
     RETURNING ${C.value}`,
    [key, String(FIRST_COUNT)],
  );
  const count = Number(row?.[C.value]);
  if (!Number.isSafeInteger(count)) throw new Error(`sync_meta ${key} is not a count`);
  return count;
};
