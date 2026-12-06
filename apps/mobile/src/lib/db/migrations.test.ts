import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it } from 'vitest';

import { LOCAL_MIGRATIONS, LOCAL_SCHEMA_VERSION } from './migrations';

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
  it('apply from scratch and again without error (IF NOT EXISTS)', () => {
    const db = openMigrated();
    for (const m of LOCAL_MIGRATIONS) for (const s of m.statements) db.exec(s);
    expect(LOCAL_SCHEMA_VERSION).toBe(LOCAL_MIGRATIONS.length);
    db.close();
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
});
