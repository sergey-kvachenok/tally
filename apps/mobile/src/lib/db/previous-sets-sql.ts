import { SET_STATUS, TABLE_NAME, type WorkoutSet } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow } from './row-mapper';
import { sqlTuples } from './sql-list';

// Last time's done sets of every card exercise in one statement: per key the newest finished
// workout with a done set of any alias (ROW_NUMBER over workout_exercises_exercise_idx), then
// that workout's done sets of those aliases. Read when a workout opens or history changes,
// never on the hot path.

const W = TABLE_NAME.Workouts;
const C = TABLE_NAME.WorkoutExercises;
const S = TABLE_NAME.Sets;

const sqlOf = (
  pairs: number,
): string => `WITH alias(key_id, exercise_id) AS (VALUES ${sqlTuples(pairs, 2)}),
last AS (
  SELECT key_id, workout_id FROM (
    SELECT a.key_id, c.workout_id,
      ROW_NUMBER() OVER (PARTITION BY a.key_id ORDER BY w.started_at DESC, w.id DESC) AS n
    FROM alias a
    JOIN ${C} c ON c.exercise_id = a.exercise_id
    JOIN ${W} w ON w.id = c.workout_id
    WHERE w.user_id = ? AND w.id <> ? AND w.finished_at IS NOT NULL AND w.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM ${S} d WHERE d.workout_exercise_id = c.id AND d.status = ?)
  ) WHERE n = 1
)
SELECT l.key_id AS prev_key, s.* FROM last l
JOIN alias a ON a.key_id = l.key_id
JOIN ${C} c ON c.workout_id = l.workout_id AND c.exercise_id = a.exercise_id
JOIN ${S} s ON s.workout_exercise_id = c.id
WHERE s.status = ?
ORDER BY l.key_id, c.position, s.set_no`;

export const selectPreviousSetsOf = (
  db: LocalDb,
  userId: string,
  aliasesByKey: ReadonlyMap<string, readonly string[]>,
  exceptWorkoutId: string,
): ReadonlyMap<string, readonly WorkoutSet[]> => {
  const pairs = [...aliasesByKey].flatMap(([key, ids]) => ids.map((id) => [key, id]));
  const found = new Map<string, WorkoutSet[]>();
  if (pairs.length === 0) return found;
  const params: SqlValue[] = [
    ...pairs.flat(),
    userId,
    exceptWorkoutId,
    SET_STATUS.Done,
    SET_STATUS.Done,
  ];
  for (const { prev_key: key, ...row } of db.all(sqlOf(pairs.length), params)) {
    const set = fromSqlRow(S, row) as unknown as WorkoutSet;
    const list = found.get(String(key)) ?? [];
    list.push(set);
    found.set(String(key), list);
  }
  return found;
};
