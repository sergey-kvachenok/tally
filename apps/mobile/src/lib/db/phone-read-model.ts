import type { ReadModel } from '@tally/shared/commands';
import { SET_STATUS, TABLE_NAME, type WorkoutSet } from '@tally/shared/model';

import type { LocalDb } from './local-db';
import { fromSqlRow } from './row-mapper';

// What the phone's screens read beyond the appliers' ReadModel: the history the placeholders
// come from ("как в прошлый раз", requirements "Откуда берётся история"; full progression S5).

export type PhoneReadModel = ReadModel & {
  /**
   * The done sets of an exercise in the most recent finished workout (not deleted, not
   * `exceptWorkoutId`) where it has one; by card position, then set number. [] = no history.
   */
  getPreviousSets(exerciseId: string, exceptWorkoutId: string): readonly WorkoutSet[];
};

// Ever done elsewhere? One probe of workout_exercises_exercise_idx; an exercise never done skips
// the walk below entirely.
const EVER_SQL = `SELECT 1 FROM ${TABLE_NAME.WorkoutExercises} INDEXED BY workout_exercises_exercise_idx
WHERE exercise_id = ? AND workout_id <> ? LIMIT 1`;

// The newest finished workout with a done set of the exercise: walks workouts_started_idx from
// the newest and stops at the first match (EXISTS), so the cost does not grow with history.
const LAST_WORKOUT_SQL = `SELECT w.id FROM ${TABLE_NAME.Workouts} w INDEXED BY workouts_started_idx
WHERE w.user_id = ? AND w.id <> ? AND w.finished_at IS NOT NULL AND w.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM ${TABLE_NAME.WorkoutExercises} c
              JOIN ${TABLE_NAME.Sets} s ON s.workout_exercise_id = c.id
              WHERE c.workout_id = w.id AND c.exercise_id = ? AND s.status = ?)
ORDER BY w.started_at DESC LIMIT 1`;

const SETS_SQL = `SELECT s.* FROM ${TABLE_NAME.Sets} s
JOIN ${TABLE_NAME.WorkoutExercises} c ON c.id = s.workout_exercise_id
WHERE c.workout_id = ? AND c.exercise_id = ? AND s.status = ?
ORDER BY c.position, s.set_no`;

/** SQL marker of the history reads (tests count them: none on the hot path). */
export const HISTORY_QUERY_MARK = 'INDEXED BY';

export const selectPreviousSets = (
  db: LocalDb,
  userId: string,
  exerciseId: string,
  exceptWorkoutId: string,
): readonly WorkoutSet[] => {
  if (db.all(EVER_SQL, [exerciseId, exceptWorkoutId]).length === 0) return [];
  const last = db.all(LAST_WORKOUT_SQL, [userId, exceptWorkoutId, exerciseId, SET_STATUS.Done])[0];
  if (last === undefined) return [];
  return db
    .all(SETS_SQL, [String(last.id), exerciseId, SET_STATUS.Done])
    .map((row) => fromSqlRow(TABLE_NAME.Sets, row) as unknown as WorkoutSet);
};
