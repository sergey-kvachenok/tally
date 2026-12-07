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

  it('a device cannot be handed to another account', async () => {
    const own = `insert into public.devices (id, user_id, platform, app_version, last_seen_at)
       values ($1, $2, 'android', '0.1.0', $3)`;
    await db.as(USER_B, own, [id(12), USER_B, T0]);
    // No WHERE clause: only the update policy's WITH CHECK guards the new row, not the read
    // policy a filtered update also applies to it.
    await expect(db.as(USER_B, 'update public.devices set user_id = $1', [USER_A])).rejects.toThrow(
      /row-level security/,
    );
    const [row] = await db.admin('select user_id from public.devices where id = $1', [id(12)]);
    expect(row?.user_id).toBe(USER_B);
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
