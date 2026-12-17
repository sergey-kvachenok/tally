import { describe, expect, it } from 'vitest';

import {
  ensureSyncMeta,
  readSyncMeta,
  SYNC_META_KEY,
  SYNC_META_TABLE,
  writeSyncMeta,
} from './sync-meta';
import { openMigratedNodeDb } from './testing/node-local-db';

describe(SYNC_META_TABLE, () => {
  it('reads null until written, then the last value', () => {
    const db = openMigratedNodeDb();
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBeNull();
    writeSyncMeta(db, SYNC_META_KEY.UserId, 'a');
    writeSyncMeta(db, SYNC_META_KEY.UserId, 'b');
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe('b');
  });

  it('creates a value once and keeps it', () => {
    const db = openMigratedNodeDb();
    let made = 0;
    const create = () => `device-${String((made += 1))}`;
    expect(ensureSyncMeta(db, SYNC_META_KEY.DeviceId, create)).toBe('device-1');
    expect(ensureSyncMeta(db, SYNC_META_KEY.DeviceId, create)).toBe('device-1');
    expect(made).toBe(1);
  });
});
