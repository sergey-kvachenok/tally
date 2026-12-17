import { describe, expect, it } from 'vitest';

import { migrateLocalDb } from './migrate';
import { LOCAL_MIGRATIONS, LOCAL_SCHEMA_VERSION } from './migrations';
import { openNodeLocalDb } from './testing/node-local-db';

describe('local SQLite migrations', () => {
  it('apply from scratch once; a second run is a no-op recorded by user_version', () => {
    const db = openNodeLocalDb();
    expect(migrateLocalDb(db)).toBe(LOCAL_SCHEMA_VERSION);
    expect(migrateLocalDb(db)).toBe(LOCAL_SCHEMA_VERSION);
    expect(LOCAL_SCHEMA_VERSION).toBe(LOCAL_MIGRATIONS.length);
  });

  it('create the phone tables and nothing else', () => {
    const db = openNodeLocalDb();
    migrateLocalDb(db);
    const tables = db
      .all("select name from sqlite_master where type = 'table' order by name")
      .map((row) => row.name);
    expect(tables).toEqual(['outbox', 'pull_deferred', 'sync_meta', 'user_settings']);
  });
});
