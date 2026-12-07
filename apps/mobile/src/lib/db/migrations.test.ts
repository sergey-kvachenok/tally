import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it } from 'vitest';

import { migrateLocalDb } from './migrate';
import { LOCAL_MIGRATIONS, LOCAL_SCHEMA_VERSION } from './migrations';
import { openNodeLocalDb } from './testing/node-local-db';

const SERVER_MIGRATIONS = join(import.meta.dirname, '../../../../../supabase/migrations');
// Server tables that never live on the phone: logs, reference config, admin.
const SERVER_ONLY = new Set([
  'profiles',
  'devices',
  'admin_users',
  'admin_actions',
  'command_log',
  'ui_events',
  'voice_turns',
  'voice_quota',
  'features',
  'plans',
  'plan_features',
  'trial_config',
  'entitlements',
  'promo_codes',
  'promo_redemptions',
]);

const serverTables = (): string[] =>
  readdirSync(SERVER_MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .flatMap((f) => [
      ...readFileSync(join(SERVER_MIGRATIONS, f), 'utf8').matchAll(/create table public\.(\w+)/g),
    ])
    .map((m) => m[1] ?? '');

const openMigrated = (): DatabaseSync => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const m of LOCAL_MIGRATIONS) for (const s of m.statements) db.exec(s);
  return db;
};

describe('local SQLite migrations', () => {
  it('apply from scratch once; a second run is a no-op recorded by user_version', () => {
    const db = openNodeLocalDb();
    expect(migrateLocalDb(db)).toBe(LOCAL_SCHEMA_VERSION);
    expect(migrateLocalDb(db)).toBe(LOCAL_SCHEMA_VERSION);
    expect(LOCAL_SCHEMA_VERSION).toBe(LOCAL_MIGRATIONS.length);
  });

  it('give user_settings the client_ts clock (migration 2)', () => {
    const db = openNodeLocalDb();
    migrateLocalDb(db);
    const columns = db.all('PRAGMA table_info(user_settings)').map((c) => c.name);
    expect(columns).toContain('client_ts');
  });

  it('give the outbox its touched rows and drop refusals that cannot be repaired (3)', () => {
    const db = openNodeLocalDb();
    for (const m of LOCAL_MIGRATIONS.slice(0, 2)) for (const s of m.statements) db.exec(s);
    db.exec('PRAGMA user_version = 2');
    const insert = `insert into outbox (command_id, kind, priority, client_ts, envelope, refusal_reason)
      values (?, 'EditSet', 'normal', 't', '{}', ?)`;
    db.run(insert, ['sent', null]);
    db.run(insert, ['refused', 'set_not_found']);
    migrateLocalDb(db);
    expect(db.all('select command_id, touched from outbox')).toEqual([
      { command_id: 'sent', touched: '[]' },
    ]);
  });

  it('upgrade a version-1 database without losing its settings row', () => {
    const db = openNodeLocalDb();
    for (const s of LOCAL_MIGRATIONS[0]?.statements ?? []) db.exec(s);
    db.exec('PRAGMA user_version = 1');
    db.run(
      `insert into user_settings (user_id, display_unit, default_rest_sec, progression_enabled,
       sound_enabled, vibration_enabled, theme, theme_mode, updated_at)
       values ('u1', 'kg', 90, 1, 1, 1, 'chalk', 'system', 't')`,
    );
    migrateLocalDb(db);
    expect(db.all('select client_ts from user_settings')[0]?.client_ts).toBe(
      '1970-01-01T00:00:00.000Z',
    );
  });

  it('add the phone-only active-row draft table (migration 7)', () => {
    const db = openMigrated();
    const columns = (
      db.prepare('pragma table_info(workout_drafts)').all() as { name: string }[]
    ).map((c) => c.name);
    expect(columns).toEqual(
      expect.arrayContaining(['id', 'workout_exercise_id', 'set_id', 'weight_kg', 'reps']),
    );
    db.close();
  });

  it('give workouts the lifecycle clock, backfilled from client_ts (migration 8)', () => {
    const db = openNodeLocalDb();
    for (const m of LOCAL_MIGRATIONS.filter((x) => x.version < 8)) {
      for (const s of m.statements) db.exec(s);
    }
    db.exec('PRAGMA user_version = 7');
    db.run(
      `insert into workouts (id, user_id, started_at, default_rest_sec, display_unit, created_at,
       updated_at, client_ts) values ('w1', 'u1', 't0', 90, 'kg', 't0', 't0', 't1')`,
    );
    migrateLocalDb(db);
    expect(db.all('select lifecycle_ts from workouts')).toEqual([{ lifecycle_ts: 't1' }]);
  });

  it('mirror every server state table', () => {
    const db = openMigrated();
    const local = new Set(
      (
        db.prepare("select name from sqlite_master where type = 'table'").all() as {
          name: string;
        }[]
      ).map((r) => r.name),
    );
    const missing = serverTables().filter((t) => !SERVER_ONLY.has(t) && !local.has(t));
    expect(missing).toEqual([]);
    db.close();
  });

  it('enforce foreign keys between workouts and sets', () => {
    const db = openMigrated();
    expect(() =>
      db
        .prepare(
          `insert into sets (id, user_id, created_at, updated_at, client_ts, workout_exercise_id, set_no, input_unit)
           values ('s1', 'u1', 't', 't', 't', 'missing', 1, 'kg')`,
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
    db.close();
  });

  it('add the overtime signal (migration 9, default 10) and drop the skip reason (10)', () => {
    const db = openNodeLocalDb();
    for (const migration of LOCAL_MIGRATIONS.filter((m) => m.version <= 8)) {
      for (const statement of migration.statements) db.exec(statement);
    }
    db.exec('PRAGMA user_version = 8');
    db.run(
      `insert into user_settings (user_id, display_unit, default_rest_sec, progression_enabled,
       sound_enabled, vibration_enabled, theme, theme_mode, updated_at)
       values ('u1', 'kg', 90, 1, 1, 1, 'chalk', 'system', 't')`,
    );
    migrateLocalDb(db);
    expect(db.all('select overtime_signal_sec from user_settings')).toEqual([
      { overtime_signal_sec: 10 },
    ]);
    const cardColumns = db.all('pragma table_info(workout_exercises)').map((c) => c.name);
    expect(cardColumns).not.toContain('skip_reason');
    expect(cardColumns).toContain('skipped_at');
  });
});
