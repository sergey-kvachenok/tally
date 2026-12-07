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

  it('a stranger cannot insert a row owned by someone else', async () => {
    await expect(
      db.as(
        USER_B,
        `insert into public.workouts (id, user_id, started_at, default_rest_sec, display_unit,
           lifecycle_ts, client_ts)
         values ($1, $2, $3, 90, 'kg', $3, $3)`,
        [id(201), USER_A, T0],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a stranger cannot update or delete another user's set (zero rows affected)", async () => {
    await db.as(USER_B, 'update public.sets set reps = 1 where id = $1', [SET_A]);
    await db.as(USER_B, 'delete from public.sets where id = $1', [SET_A]);
    const rows = await db.admin<{ reps: number }>('select reps from public.sets where id = $1', [
      SET_A,
    ]);
    expect(rows[0]?.reps).toBe(5);
  });

  it('the owner can write own rows', async () => {
    await db.as(
      USER_A,
      `insert into public.devices (id, user_id, platform, app_version, last_seen_at)
       values ($1, $2, 'android', '0.1.0', $3)`,
      [DEVICE_A, USER_A, T0],
    );
    await db.as(USER_A, 'update public.sets set reps = 6 where id = $1', [SET_A]);
    const rows = await db.admin<{ reps: number }>('select reps from public.sets where id = $1', [
      SET_A,
    ]);
    expect(rows[0]?.reps).toBe(6);
  });

  it('a blocked user reads and writes nothing', async () => {
    await db.admin("update public.profiles set status = 'blocked' where id = $1", [USER_A]);
    expect(await count(USER_A, 'workouts')).toBe(0);
    expect(await count(USER_A, 'sets')).toBe(0);
    await db.as(USER_A, 'update public.sets set reps = 9 where id = $1', [SET_A]);
    const rows = await db.admin<{ reps: number }>('select reps from public.sets where id = $1', [
      SET_A,
    ]);
    expect(rows[0]?.reps).toBe(6);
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
