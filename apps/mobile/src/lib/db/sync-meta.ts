import { z } from 'zod';

import type { LocalDb } from './local-db';
import { columnNamesOf } from './schema/column-spec';

// Device-side keys in sync_meta (one row per key): the phone's user and its device id.

export const SYNC_META_KEY = {
  UserId: 'user_id',
  DeviceId: 'device_id',
} as const;
type SyncMetaKey = (typeof SYNC_META_KEY)[keyof typeof SYNC_META_KEY];

export const SYNC_META_TABLE = 'sync_meta';

/** The owner of the table's shape: its DDL is generated from it. */
export const syncMetaRowSchema = z.object({ key: z.enum(SYNC_META_KEY), value: z.string() });

const C = columnNamesOf(syncMetaRowSchema);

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

/** The stored value, or the one `create` makes, stored once and kept forever after. */
export const ensureSyncMeta = (db: LocalDb, key: SyncMetaKey, create: () => string): string => {
  const known = readSyncMeta(db, key);
  if (known !== null) return known;
  const value = create();
  writeSyncMeta(db, key, value);
  return value;
};
