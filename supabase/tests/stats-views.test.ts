import { estimateOneRepMax, setVolumeKg } from '@tally/shared/stats';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import {
  T0,
  USER_A,
  USER_B,
  id,
  insertExercise,
  insertSet,
  insertWorkout,
  insertWorkoutExercise,
} from './fixtures';

// One workout of user A: bench (weight × reps, incl. a warm-up and a not-done set), pull-up
// (bodyweight, body weight logged 3 days earlier), plank (time), lunges (per side).
const BENCH = id(101);
const PULL_UP = id(102);
const PLANK = id(103);
const LUNGE = id(104);
const WORKOUT = id(200);
const WE_BENCH = id(301);
const WE_PULL_UP = id(302);
const WE_PLANK = id(303);
const WE_LUNGE = id(304);
const BODY_WEIGHT_KG = 80;
const STARTED_AT = '2026-03-02T10:00:00Z';
const FINISHED_AT = '2026-03-02T11:00:00Z';

const benchSets = [
  { setNo: 1, weightKg: 60, reps: 10, setType: 'warmup' as const },
  { setNo: 2, weightKg: 100, reps: 8 },
  { setNo: 3, weightKg: 100, reps: 6 },
  { setNo: 4, weightKg: 105, reps: 3 },
  { setNo: 5, weightKg: 105, reps: 3, status: 'not_done' as const },
];

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(USER_A);
  await db.createUser(USER_B);
  await insertExercise(db, USER_A, { id: BENCH, type: 'weight_reps' });
  await insertExercise(db, USER_A, { id: PULL_UP, type: 'bodyweight' });
  await insertExercise(db, USER_A, { id: PLANK, type: 'time' });
  await insertExercise(db, USER_A, { id: LUNGE, type: 'weight_reps', perSide: true });
  await db.admin(
    `insert into public.body_weight_entries (id, user_id, measured_at, weight_kg, client_ts)
     values ($1, $2, '2026-02-27T08:00:00Z', $3, $4)`,
    [id(900), USER_A, BODY_WEIGHT_KG, T0],
  );
  await insertWorkout(db, USER_A, { id: WORKOUT, startedAt: STARTED_AT, finishedAt: FINISHED_AT });
  await db.admin(
    `insert into public.workout_pauses (id, user_id, workout_id, started_at, ended_at, client_ts)
     values ($1, $2, $3, '2026-03-02T10:20:00Z', '2026-03-02T10:25:00Z', $4)`,
    [id(800), USER_A, WORKOUT, T0],
  );
  await insertWorkoutExercise(db, USER_A, WE_BENCH, WORKOUT, BENCH, 0);
  await insertWorkoutExercise(db, USER_A, WE_PULL_UP, WORKOUT, PULL_UP, 1);
  await insertWorkoutExercise(db, USER_A, WE_PLANK, WORKOUT, PLANK, 2);
  await insertWorkoutExercise(db, USER_A, WE_LUNGE, WORKOUT, LUNGE, 3);
  const otherSets = [
    { workoutExerciseId: WE_PULL_UP, setNo: 1, weightKg: 10, reps: 5 },
    { workoutExerciseId: WE_PULL_UP, setNo: 2, weightKg: 0, reps: 8 },
    { workoutExerciseId: WE_PLANK, setNo: 1, weightKg: null, reps: null, seconds: 75 },
    { workoutExerciseId: WE_LUNGE, setNo: 1, weightKg: 20, reps: 10 },
  ];
  const all = [...benchSets.map((s) => ({ workoutExerciseId: WE_BENCH, ...s })), ...otherSets];
  for (const [i, s] of all.entries()) await insertSet(db, USER_A, { id: id(400 + i), ...s });
});
afterAll(() => db.close());

type SessionRow = {
  exercise_id: string;
  best_weight_kg: string | null;
  best_reps: number | null;
  best_e1rm_kg: string | null;
  volume_kg: string | null;
  best_seconds: number | null;
  sets_done: number;
};
const session = async (exerciseId: string): Promise<SessionRow> => {
  const rows = await db.as<SessionRow>(
    USER_A,
    'select * from public.v_exercise_session_stats where exercise_id = $1',
    [exerciseId],
  );
  expect(rows).toHaveLength(1);
  return rows[0]!;
};
const num = (v: string | null): number | null => (v === null ? null : Number(v));

describe('v_exercise_session_stats', () => {
  it('matches the shared e1RM and volume formulas on work sets only', async () => {
    const row = await session(BENCH);
    const work = benchSets.filter((s) => s.setType !== 'warmup' && s.status !== 'not_done');
    const expectedE1rm = Math.max(...work.map((s) => estimateOneRepMax(s.weightKg, s.reps) ?? 0));
    const expectedVolume = work.reduce((sum, s) => sum + setVolumeKg(s.weightKg, s.reps, false), 0);
    expect(num(row.best_e1rm_kg)).toBeCloseTo(expectedE1rm, 6);
    expect(num(row.volume_kg)).toBeCloseTo(expectedVolume, 6);
    expect(num(row.best_weight_kg)).toBe(105);
    expect(row.best_reps).toBe(3);
    expect(row.sets_done).toBe(3);
  });

  it('adds the body weight logged within 14 days for bodyweight exercises', async () => {
    const row = await session(PULL_UP);
    const load1 = BODY_WEIGHT_KG + 10;
    const load2 = BODY_WEIGHT_KG;
    expect(num(row.best_e1rm_kg)).toBeCloseTo(
      Math.max(estimateOneRepMax(load1, 5)!, estimateOneRepMax(load2, 8)!),
      6,
    );
    expect(num(row.volume_kg)).toBeCloseTo(
      setVolumeKg(load1, 5, false) + setVolumeKg(load2, 8, false),
      6,
    );
    expect(num(row.best_weight_kg)).toBe(10);
  });

  it('doubles the volume of per-side exercises', async () => {
    const row = await session(LUNGE);
    expect(num(row.volume_kg)).toBe(setVolumeKg(20, 10, true));
  });

  it('reports duration for time exercises and no e1RM', async () => {
    const row = await session(PLANK);
    expect(row.best_seconds).toBe(75);
    expect(row.best_e1rm_kg).toBeNull();
  });

  it('is empty for a stranger', async () => {
    expect(await db.as(USER_B, 'select * from public.v_exercise_session_stats')).toHaveLength(0);
  });
});

describe('workout, calendar and month views', () => {
  it('v_workout_summary subtracts pauses and counts not-done sets', async () => {
    const [row] = await db.as<Record<string, unknown>>(
      USER_A,
      'select * from public.v_workout_summary',
    );
    expect(row).toMatchObject({
      total_sec: 3600,
      paused_sec: 300,
      net_sec: 3300,
      sets_done: 7,
      sets_not_done: 1,
    });
  });

  it('v_calendar_days and v_month_totals aggregate the same numbers', async () => {
    const [day] = await db.as<{ day: string; sets_done: number }>(
      USER_A,
      'select day::text as day, sets_done from public.v_calendar_days',
    );
    expect(day).toMatchObject({ day: '2026-03-02', sets_done: 7 });
    const [month] = await db.as<{ month: string; workouts: number; total_sec: number }>(
      USER_A,
      'select month::text as month, workouts, total_sec from public.v_month_totals',
    );
    expect(month).toMatchObject({ month: '2026-03-01', workouts: 1, total_sec: 3600 });
  });

  it('v_exercise_summary lists each exercise once with its last workout', async () => {
    const rows = await db.as<{ exercise_id: string; sessions: number }>(
      USER_A,
      'select * from public.v_exercise_summary order by exercise_id',
    );
    expect(rows.map((r) => r.exercise_id)).toEqual([BENCH, PULL_UP, PLANK, LUNGE]);
    expect(rows.every((r) => r.sessions === 1)).toBe(true);
  });
});
