import { COMMAND_KIND } from '@tally/shared/commands';
import { makeCommand } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import {
  DEVICE_A,
  T0,
  USER_A,
  USER_B,
  id,
  insertExercise,
  insertSet,
  insertWorkout,
  insertWorkoutExercise,
} from './fixtures';

const EXERCISE_A = id(100);
const WORKOUT_A = id(200);
const WORKOUT_EXERCISE_A = id(300);
const SET_A = id(400);

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(USER_A);
  await db.createUser(USER_B);
  await insertExercise(db, USER_A, { id: EXERCISE_A, type: 'weight_reps' });
  await insertWorkout(db, USER_A, { id: WORKOUT_A, startedAt: T0 });
  await insertWorkoutExercise(db, USER_A, WORKOUT_EXERCISE_A, WORKOUT_A, EXERCISE_A);
  await insertSet(db, USER_A, {
    id: SET_A,
    workoutExerciseId: WORKOUT_EXERCISE_A,
    setNo: 1,
    weightKg: 100,
    reps: 5,
  });
});
afterAll(() => db.close());

const count = async (userId: string, table: string): Promise<number> => {
  const rows = await db.as<{ n: number }>(userId, `select count(*)::int as n from public.${table}`);
  return rows[0]!.n;
};

const appVersion = async (deviceId: string): Promise<unknown> =>
  (await db.admin('select app_version from public.devices where id = $1', [deviceId]))[0]
    ?.app_version;

describe('RLS: everyone sees and changes only their own rows', () => {
  it('the owner reads own workouts and sets', async () => {
    expect(await count(USER_A, 'workouts')).toBe(1);
    expect(await count(USER_A, 'workout_exercises')).toBe(1);
    expect(await count(USER_A, 'sets')).toBe(1);
  });

  it('a stranger sees no workouts, exercises or sets of another user', async () => {
    expect(await count(USER_B, 'workouts')).toBe(0);
    expect(await count(USER_B, 'workout_exercises')).toBe(0);
    expect(await count(USER_B, 'sets')).toBe(0);
    expect(await count(USER_B, 'user_exercises')).toBe(0);
  });

  it('the owner registers its device directly; a stranger cannot write it', async () => {
    const device = `insert into public.devices (id, user_id, platform, app_version, last_seen_at)
       values ($1, $2, 'android', '0.1.0', $3)`;
    await db.as(USER_A, device, [DEVICE_A, USER_A, T0]);
    await expect(db.as(USER_B, device, [id(11), USER_A, T0])).rejects.toThrow(/row-level security/);
    await db.as(USER_B, "update public.devices set app_version = '9' where id = $1", [DEVICE_A]);
    await expect(
      db.as(USER_B, 'delete from public.devices where id = $1', [DEVICE_A]),
    ).rejects.toThrow(/permission denied/);
    expect(await appVersion(DEVICE_A)).toBe('0.1.0');
  });

  it('no client writes a state table directly; apply_commands does', async () => {
    for (const sql of [
      'update public.sets set reps = 6 where id = $1',
      'delete from public.sets where id = $1',
    ]) {
      await expect(db.as(USER_A, sql, [SET_A])).rejects.toThrow(/permission denied/);
    }
    const settings = makeCommand(
      COMMAND_KIND.UpdateSettings,
      { soundEnabled: false },
      {
        commandId: id(600),
        clientTs: T0,
        deviceId: DEVICE_A,
      },
    );
    const { results } = await db.applyCommands(USER_A, [settings]);
    expect(results[0]?.result).toBe('applied');
  });

  it('only the device upsert is granted to clients, on every table', async () => {
    const writes = await db.admin<{ grant: string }>(`
      select c.relname || ' ' || r.role || ' ' || op as grant
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join unnest(array['anon', 'authenticated']) r (role)
      cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) op
      where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege(r.role, c.oid, op)
      order by 1`);
    expect(writes.map((w) => w.grant)).toEqual([
      'devices authenticated INSERT',
      'devices authenticated UPDATE',
    ]);
    const policies = await db.admin<{ name: string }>(`
      select c.relname || ': ' || pol.polcmd::text as name from pg_policy pol
      join pg_class c on c.oid = pol.polrelid where pol.polcmd <> 'r' order by 1`);
    expect(policies.map((p) => p.name)).toEqual(['devices: a', 'devices: w']);
  });

  it('a table the owner template sets up is readable, not writable', async () => {
    await db.admin('create table public.template_probe (id uuid primary key, user_id uuid)');
    await db.admin("select public.add_owner_policies('template_probe')");
    const [row] = await db.admin<{ reads: boolean; writes: boolean }>(`
      select has_table_privilege('authenticated', 'public.template_probe', 'SELECT') as reads,
        has_table_privilege('authenticated', 'public.template_probe', 'INSERT, UPDATE, DELETE')
          as writes`);
    expect(row).toEqual({ reads: true, writes: false });
    await db.admin('drop table public.template_probe');
  });

  it('a blocked user reads and writes nothing', async () => {
    await db.admin("update public.profiles set status = 'blocked' where id = $1", [USER_A]);
    expect(await count(USER_A, 'workouts')).toBe(0);
    expect(await count(USER_A, 'sets')).toBe(0);
    await db.as(USER_A, "update public.devices set app_version = '9' where id = $1", [DEVICE_A]);
    expect(await appVersion(DEVICE_A)).toBe('0.1.0');
    await db.admin("update public.profiles set status = 'active' where id = $1", [USER_A]);
    expect(await count(USER_A, 'workouts')).toBe(1);
  });

  it('every signed-in user reads the catalog and reference tables', async () => {
    await db.admin(
      `insert into public.catalog_exercises (id, slug, type, equipment, default_step_kg, default_step_lb, catalog_version)
       values ($1, 'test-press', 'weight_reps', 'barbell', 2.5, 5, 1)`,
      [id(500)],
    );
    expect(await count(USER_B, 'catalog_exercises')).toBe(1);
    expect(await count(USER_B, 'features')).toBeGreaterThan(0);
  });

  it('nobody reads admin_users or promo_codes through the API', async () => {
    await expect(db.as(USER_A, 'select * from public.admin_users')).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.as(USER_A, 'select * from public.promo_codes')).rejects.toThrow(
      /permission denied/,
    );
  });
});
