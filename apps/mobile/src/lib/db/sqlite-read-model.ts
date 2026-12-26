import type { ReadModel, TableRow } from '@tally/shared/commands';
import { inPlaceOrder } from '@tally/shared/exercise';
import {
  catalogExerciseRowShape,
  columnNamesOf,
  FINISHED,
  NAMED_EXERCISE_FIELDS,
  ROW_SCHEMAS,
  RUNNING,
  SETTINGS_ROW,
  snakeOf,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';
import { z } from 'zod';

import { readCatalogEntry } from './catalog-store';
import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow } from './row-mapper';
import { whereSql } from './schema/ddl';
import { chunked, sqlList } from './sql-list';
import { primaryKeyOf } from './table-schemas';
import { readStoredRows } from './write-row-changes';

// The shared ReadModel over the phone's SQLite: what dispatch gives the pure appliers and what
// the store projects. Synchronous, read-only; rows come back in row-schema (camelCase) shape.

/** The row of `table` whose key is `id`, or null. */
const oneOf = <T extends TableName>(db: LocalDb, table: T, id: SqlValue): TableRow[T] | null => {
  const row = db.all(`SELECT * FROM ${table} WHERE ${primaryKeyOf(table)} = ? LIMIT 1`, [id])[0];
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

type PlacedTable =
  | typeof TABLE_NAME.ExerciseSets
  | typeof TABLE_NAME.ExerciseEditSets
  | typeof TABLE_NAME.WorkoutExercises
  | typeof TABLE_NAME.WorkoutSets;

/** The rows of a table with places whose column `parent` holds one of `ids`, in their order. */
const placedOf = <T extends PlacedTable>(
  db: LocalDb,
  table: T,
  parent: string,
  ...ids: readonly string[]
): readonly TableRow[T][] =>
  chunked(ids)
    .flatMap((piece) =>
      db.all(`SELECT * FROM ${table} WHERE ${parent} IN (${sqlList(piece)})`, piece),
    )
    .map((row) => fromSqlRow(table, row) as unknown as TableRow[T])
    .sort(inPlaceOrder);

const { exerciseId: EXERCISE_ID } = columnNamesOf(ROW_SCHEMAS.exercise_sets);
const { editsId: EDITS_ID } = columnNamesOf(ROW_SCHEMAS.exercise_edit_sets);
const { workoutId: WORKOUT_ID } = columnNamesOf(ROW_SCHEMAS.workout_exercises);
const { workoutExerciseId: WORKOUT_EXERCISE_ID } = columnNamesOf(ROW_SCHEMAS.workout_sets);
const { [RUNNING.field]: STATE } = columnNamesOf(ROW_SCHEMAS.workouts);
const WHERE_RUNNING = whereSql({ column: STATE, is: RUNNING.is });
const { exerciseSlug: EXERCISE_SLUG } = columnNamesOf(z.object(catalogExerciseRowShape));

const NAMED_EXERCISE_COLUMNS = NAMED_EXERCISE_FIELDS.map(snakeOf);

/** Of a row that names an exercise in one of `columns`: that it is the one of `key`. */
const whereOneHolds = (columns: readonly string[], key: string) => ({
  where: columns.map((column) => `${column} = ?`).join(' OR '),
  values: columns.map(() => key),
});

type ExerciseTable = typeof TABLE_NAME.ExerciseEdits | typeof TABLE_NAME.ArchivedExercises;

/** The user's row about an exercise, found by one of `columns`: their unique indexes refuse another. */
const aboutExercise = <T extends ExerciseTable>(
  db: LocalDb,
  table: T,
  key: string,
  ...columns: readonly string[]
): TableRow[T] | null => {
  const { where, values } = whereOneHolds(columns, key);
  const [row] = db.all(`SELECT * FROM ${table} WHERE ${where}`, values);
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

/** The running workout: the table's partial unique index refuses another. */
const runningWorkout = (db: LocalDb): TableRow[typeof TABLE_NAME.Workouts] | null => {
  const [row] = db.all(`SELECT * FROM ${TABLE_NAME.Workouts} ${WHERE_RUNNING}`);
  return row === undefined
    ? null
    : (fromSqlRow(TABLE_NAME.Workouts, row) as unknown as TableRow[typeof TABLE_NAME.Workouts]);
};

/** Asks of the exercise's own cards, each by the key of its workout; no row of the history is read out. */
const countFinishedWorkouts = (db: LocalDb, key: string): number => {
  const { Workouts, WorkoutExercises } = TABLE_NAME;
  const { where, values } = whereOneHolds(NAMED_EXERCISE_COLUMNS, key);
  const [row] = db.all(
    `SELECT COUNT(DISTINCT ${WORKOUT_ID}) AS count FROM ${WorkoutExercises} WHERE (${where})
      AND EXISTS (SELECT 1 FROM ${Workouts} WHERE ${primaryKeyOf(Workouts)} = ${WORKOUT_ID} AND ${STATE} = ?)`,
    [...values, FINISHED.is],
  );
  return Number(row?.count ?? 0);
};

export const createSqliteReadModel = (db: LocalDb): ReadModel => ({
  getSettings: () => oneOf(db, TABLE_NAME.UserSettings, SETTINGS_ROW.Phone),
  getExercise: (id) => oneOf(db, TABLE_NAME.Exercises, id),
  getExerciseSets: (exerciseId) => placedOf(db, TABLE_NAME.ExerciseSets, EXERCISE_ID, exerciseId),
  getCatalogEntry: (slug) => readCatalogEntry(db, slug),
  getExerciseEdits: (exerciseSlug) =>
    aboutExercise(db, TABLE_NAME.ExerciseEdits, exerciseSlug, EXERCISE_SLUG),
  getExerciseEditSets: (editsId) => placedOf(db, TABLE_NAME.ExerciseEditSets, EDITS_ID, editsId),
  getArchivedExercise: (key) =>
    aboutExercise(db, TABLE_NAME.ArchivedExercises, key, ...NAMED_EXERCISE_COLUMNS),
  getWorkout: (id) => oneOf(db, TABLE_NAME.Workouts, id),
  getRunningWorkout: () => runningWorkout(db),
  countFinishedWorkouts: (key) => countFinishedWorkouts(db, key),
  getWorkoutExercise: (id) => oneOf(db, TABLE_NAME.WorkoutExercises, id),
  getWorkoutExercises: (workoutId) =>
    placedOf(db, TABLE_NAME.WorkoutExercises, WORKOUT_ID, workoutId),
  getWorkoutSet: (id) => oneOf(db, TABLE_NAME.WorkoutSets, id),
  getWorkoutSets: (cardIds) =>
    placedOf(db, TABLE_NAME.WorkoutSets, WORKOUT_EXERCISE_ID, ...cardIds),
  rows: <T extends TableName>(table: T, ids?: readonly string[]) =>
    [...readStoredRows(db, table, ids).values()] as unknown as TableRow[T][],
});
