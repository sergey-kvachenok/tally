import { TABLE_NAME, type UserExercise } from '@tally/shared/model';

import type { LocalDb } from './local-db';
import { fromSqlRow } from './row-mapper';

// What the exercise search sheet (S3.2) offers: the user's library rows that are not merged
// into another row (a second device's copy of a catalog exercise), not archived, not hidden.
// Ordered by id so every call answers the same list; names come from the screen's join.

export const selectLiveExercises = (db: LocalDb, userId: string): readonly UserExercise[] =>
  db
    .all(
      `SELECT * FROM ${TABLE_NAME.UserExercises}
       WHERE user_id = ? AND merged_into IS NULL AND archived_at IS NULL AND hidden = 0
       ORDER BY id`,
      [userId],
    )
    .map((row) => fromSqlRow(TABLE_NAME.UserExercises, row) as unknown as UserExercise);
