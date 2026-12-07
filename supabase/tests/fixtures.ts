// Deterministic fixtures for schema tests: fixed ids, fixed clock, no randomness.
import type { SchemaDb } from './harness';

/** A readable, valid UUID built from a small number: id(7) -> 00000000-0000-4000-8000-000000000007. */
export const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const USER_A = id(1);
export const USER_B = id(2);
export const DEVICE_A = id(10);
export const T0 = '2026-03-02T10:00:00Z';

export type ExerciseFixture = {
  id: string;
  type: 'weight_reps' | 'bodyweight' | 'time';
  perSide?: boolean;
};

export const insertExercise = async (
  db: SchemaDb,
  userId: string,
  e: ExerciseFixture,
): Promise<void> => {
  await db.admin(
    `insert into public.user_exercises (id, user_id, name, type, step_kg, step_lb, per_side, client_ts)
     values ($1, $2, $3, $4, 2.5, 5, $5, $6)`,
    [e.id, userId, `exercise ${e.id}`, e.type, e.perSide ?? false, T0],
  );
};

export type WorkoutFixture = {
  id: string;
  startedAt: string;
  finishedAt?: string;
  templateId?: string;
};

export const insertWorkout = async (
  db: SchemaDb,
  userId: string,
  w: WorkoutFixture,
): Promise<void> => {
  await db.admin(
    `insert into public.workouts (id, user_id, template_id, started_at, finished_at, finish_kind,
       default_rest_sec, display_unit, lifecycle_ts, client_ts)
     values ($1, $2, $3, $4, $5, $6, 90, 'kg', $4, $4)`,
    [
      w.id,
      userId,
      w.templateId ?? null,
      w.startedAt,
      w.finishedAt ?? null,
      w.finishedAt ? 'manual' : null,
    ],
  );
};

export const insertWorkoutExercise = async (
  db: SchemaDb,
  userId: string,
  workoutExerciseId: string,
  workoutId: string,
  exerciseId: string,
  position = 0,
): Promise<void> => {
  await db.admin(
    `insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position, client_ts)
     values ($1, $2, $3, $4, $5, $6)`,
    [workoutExerciseId, userId, workoutId, exerciseId, position, T0],
  );
};

export type SetFixture = {
  id: string;
  workoutExerciseId: string;
  setNo: number;
  weightKg: number | null;
  reps: number | null;
  seconds?: number | null;
  setType?: 'work' | 'warmup' | 'drop';
  status?: 'pending' | 'done' | 'not_done';
  doneAt?: string;
};

export const insertSet = async (db: SchemaDb, userId: string, s: SetFixture): Promise<void> => {
  const status = s.status ?? 'done';
  await db.admin(
    `insert into public.sets (id, user_id, workout_exercise_id, set_no, set_type, status, weight_kg, reps,
       seconds, input_unit, done_at, client_ts)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'kg', $10, $11)`,
    [
      s.id,
      userId,
      s.workoutExerciseId,
      s.setNo,
      s.setType ?? 'work',
      status,
      s.weightKg,
      s.reps,
      s.seconds ?? null,
      status === 'done' ? (s.doneAt ?? T0) : null,
      T0,
    ],
  );
};

/** A registered app instance: StartWorkout / ClaimWorkout name only registered devices. */
export const insertDevice = async (
  db: SchemaDb,
  userId: string,
  deviceId: string,
): Promise<void> => {
  await db.admin(
    `insert into public.devices (id, user_id, platform, app_version, last_seen_at)
     values ($1, $2, 'android', '1.0.0', $3)`,
    [deviceId, userId, T0],
  );
};
