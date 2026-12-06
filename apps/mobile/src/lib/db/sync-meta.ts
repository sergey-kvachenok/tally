import type { LocalDb } from './local-db';

// Device-side bookmarks in sync_meta (one row per key).

export const SYNC_META_KEY = {
  UserId: 'user_id',
  DeviceId: 'device_id',
  CatalogVersion: 'catalog_version',
  /** Before per-scope bookmarks: one bookmark for every table (read as their fallback). */
  LastPullAt: 'last_pull_at',
  /** The user id the devices row was registered for; absent = register before sending. */
  DeviceRegisteredFor: 'device_registered_for',
} as const;
/** A pull bookmark per scope (a table or the command log): `last_pull_at:<scope>`. */
export type PullBookmarkKey = `${typeof SYNC_META_KEY.LastPullAt}:${string}`;
export type SyncMetaKey = (typeof SYNC_META_KEY)[keyof typeof SYNC_META_KEY] | PullBookmarkKey;

export const readSyncMeta = (db: LocalDb, key: SyncMetaKey): string | null => {
  const value = db.all('SELECT value FROM sync_meta WHERE key = ?', [key])[0]?.value;
  return typeof value === 'string' ? value : null;
};

export const writeSyncMeta = (db: LocalDb, key: SyncMetaKey, value: string): void => {
  db.run(
    'INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
};

export const clearSyncMeta = (db: LocalDb, key: SyncMetaKey): void => {
  db.run('DELETE FROM sync_meta WHERE key = ?', [key]);
};

/** The stored value, or the one `create` makes, stored once and kept forever after. */
export const ensureSyncMeta = (db: LocalDb, key: SyncMetaKey, create: () => string): string => {
  const known = readSyncMeta(db, key);
  if (known !== null) return known;
  const value = create();
  writeSyncMeta(db, key, value);
  return value;
};
