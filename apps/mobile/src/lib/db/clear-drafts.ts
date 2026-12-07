import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb } from './local-db';

// The phone-only active-row draft never outlives its row: a server row deleted locally (pull,
// discard, a deferred row the server no longer has) takes the draft that points at it along,
// as the shared appliers do for local deletes (decisions/offline.md).

/** Draft column that names a row of each table. */
const DRAFT_COLUMN: Readonly<Partial<Record<TableName, string>>> = {
  [TABLE_NAME.Sets]: 'set_id',
  [TABLE_NAME.WorkoutExercises]: 'workout_exercise_id',
  [TABLE_NAME.Workouts]: 'id',
};

/** The ids of every active-row draft (one per workout, so a handful at most). */
export const readDraftIds = (db: LocalDb): readonly string[] =>
  db.all(`SELECT id FROM ${TABLE_NAME.WorkoutDrafts}`).map((row) => String(row.id));

/** Deletes the drafts that point at the rows these changes delete. */
export const clearDraftsOfDeleted = (db: LocalDb, changes: readonly RowChange[]): void => {
  for (const change of changes) {
    const column = DRAFT_COLUMN[change.table];
    if (change.op === ROW_CHANGE_OP.Delete && column !== undefined) {
      db.run(`DELETE FROM ${TABLE_NAME.WorkoutDrafts} WHERE ${column} = ?`, [change.id]);
    }
  }
};
