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

const PREVIOUS_SETS_SQL = `
SELECT s.* FROM ${TABLE_NAME.Sets} s
JOIN ${TABLE_NAME.WorkoutExercises} c ON c.id = s.workout_exercise_id
WHERE s.status = ? AND c.exercise_id = ? AND c.workout_id = (
  SELECT w.id FROM ${TABLE_NAME.Workouts} w
  JOIN ${TABLE_NAME.WorkoutExercises} wc ON wc.workout_id = w.id
  JOIN ${TABLE_NAME.Sets} ws ON ws.workout_exercise_id = wc.id
  WHERE w.user_id = ? AND w.id <> ? AND w.finished_at IS NOT NULL AND w.deleted_at IS NULL
    AND wc.exercise_id = ? AND ws.status = ?
  ORDER BY w.started_at DESC, w.id DESC
  LIMIT 1)
ORDER BY c.position, s.set_no`;

export const selectPreviousSets = (
  db: LocalDb,
  userId: string,
  exerciseId: string,
  exceptWorkoutId: string,
): readonly WorkoutSet[] =>
  db
    .all(PREVIOUS_SETS_SQL, [
      SET_STATUS.Done,
      exerciseId,
      userId,
      exceptWorkoutId,
      exerciseId,
      SET_STATUS.Done,
    ])
    .map((row) => fromSqlRow(TABLE_NAME.Sets, row) as unknown as WorkoutSet);
