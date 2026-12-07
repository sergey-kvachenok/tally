import type { TableRow } from '@tally/shared/commands';
import type { LocalizedNames } from '@tally/shared/i18n';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { exerciseLookupOf, sqliteExerciseSource } from './exercise-lookup';
import type { PhoneReadModel } from './phone-read-model';
import { selectPreviousSetsOf } from './previous-sets-sql';
import { fromSqlRow } from './row-mapper';
import { chunked, sqlList } from './sql-list';
import { primaryKeyOf } from './table-schemas';

// The shared ReadModel over the SQLite mirror: what dispatch and the Realtime handler give
// the pure appliers, plus the history the screens read (PhoneReadModel). Synchronous, read-only; rows come back in row-schema (camelCase) shape.

const rowsOf = <T extends TableName>(
  db: LocalDb,
  table: T,
  where: string,
  params: readonly SqlValue[],
): TableRow[T][] =>
  db
    .all(`SELECT * FROM ${table} WHERE ${where}`, params)
    .map((row) => fromSqlRow(table, row) as unknown as TableRow[T]);

const oneOf = <T extends TableName>(
  db: LocalDb,
  table: T,
  where: string,
  params: readonly SqlValue[],
): TableRow[T] | null => rowsOf(db, table, `${where} LIMIT 1`, params)[0] ?? null;

/** Names of a catalog exercise per locale, from the catalog mirror. */
const catalogNamesOf = (db: LocalDb, catalogId: string): LocalizedNames =>
  Object.fromEntries(
    db
      .all('SELECT locale, name FROM catalog_exercise_names WHERE exercise_id = ?', [catalogId])
      .map((row) => [String(row.locale), String(row.name)]),
  );

export const createSqliteReadModel = (db: LocalDb, userId: string): PhoneReadModel => ({
  userId,
  getWorkout: (id) => oneOf(db, TABLE_NAME.Workouts, 'id = ?', [id]),
  getActiveWorkout: (owner) =>
    oneOf(
      db,
      TABLE_NAME.Workouts,
      'user_id = ? AND finished_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC',
      [owner],
    ),
  getWorkoutExercise: (id) => oneOf(db, TABLE_NAME.WorkoutExercises, 'id = ?', [id]),
  getExercisesOfWorkout: (workoutId) =>
    rowsOf(db, TABLE_NAME.WorkoutExercises, 'workout_id = ? ORDER BY position, id', [workoutId]),
  getSet: (id) => oneOf(db, TABLE_NAME.Sets, 'id = ?', [id]),
  getSetsOfExercise: (cardId) =>
    rowsOf(db, TABLE_NAME.Sets, 'workout_exercise_id = ? ORDER BY set_no', [cardId]),
  getSettings: (owner) => oneOf(db, TABLE_NAME.UserSettings, 'user_id = ?', [owner]),
  getExercise: (id) => oneOf(db, TABLE_NAME.UserExercises, 'id = ?', [id]),
  getExerciseByCatalogId: (catalogId) =>
    oneOf(db, TABLE_NAME.UserExercises, 'catalog_id = ? AND merged_into IS NULL ORDER BY id', [
      catalogId,
    ]),
  hasCatalogExercise: (catalogId) =>
    db.all('SELECT 1 FROM catalog_exercises WHERE id = ? LIMIT 1', [catalogId]).length > 0,
  getCatalogNames: (catalogId) => catalogNamesOf(db, catalogId),
  getNote: (id) => oneOf(db, TABLE_NAME.Notes, 'id = ?', [id]),
  getNotesOfWorkout: (workoutId) =>
    rowsOf(db, TABLE_NAME.Notes, 'workout_id = ? ORDER BY id', [workoutId]),
  getWorkoutDraft: (workoutId) => oneOf(db, TABLE_NAME.WorkoutDrafts, 'id = ?', [workoutId]),
  getSetsOfWorkout: (workoutId) =>
    rowsOf(
      db,
      TABLE_NAME.Sets,
      `workout_exercise_id IN (SELECT id FROM ${TABLE_NAME.WorkoutExercises} WHERE workout_id = ?)
       ORDER BY workout_exercise_id, set_no`,
      [workoutId],
    ),
  getRowsByIds: (table, ids) =>
    chunked(ids).flatMap((piece) =>
      rowsOf(db, table, `${primaryKeyOf(table)} IN (${sqlList(piece)})`, piece),
    ),
  getExerciseLookup: (ids) => exerciseLookupOf(sqliteExerciseSource(db), ids),
  getPreviousSetsOf: (aliases, exceptWorkoutId) =>
    selectPreviousSetsOf(db, userId, aliases, exceptWorkoutId),
});
