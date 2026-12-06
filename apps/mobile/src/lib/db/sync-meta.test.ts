import { describe, expect, it } from 'vitest';

import {
  clearSyncMeta,
  ensureSyncMeta,
  readSyncMeta,
  SYNC_META_KEY,
  writeSyncMeta,
} from './sync-meta';
import { openMigratedNodeDb } from './testing/node-local-db';

describe('sync_meta', () => {
  it('reads null until written, then the last value', () => {
    const db = openMigratedNodeDb();
    expect(readSyncMeta(db, SYNC_META_KEY.LastPullAt)).toBeNull();
    writeSyncMeta(db, SYNC_META_KEY.LastPullAt, 'a');
    writeSyncMeta(db, SYNC_META_KEY.LastPullAt, 'b');
    expect(readSyncMeta(db, SYNC_META_KEY.LastPullAt)).toBe('b');
  });

  it('creates a value once and keeps it', () => {
    const db = openMigratedNodeDb();
    let made = 0;
    const create = () => `device-${String((made += 1))}`;
    expect(ensureSyncMeta(db, SYNC_META_KEY.DeviceId, create)).toBe('device-1');
    expect(ensureSyncMeta(db, SYNC_META_KEY.DeviceId, create)).toBe('device-1');
    expect(made).toBe(1);
  });

  it('forgets a cleared value', () => {
    const db = openMigratedNodeDb();
    writeSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor, 'user');
    clearSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor);
    expect(readSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor)).toBeNull();
  });
});
