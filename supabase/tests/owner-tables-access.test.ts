import { TABLE_NAME, type TableName } from '@tally/shared/model';
import {
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeExerciseSet,
  makeGroupPlace,
  makeOwnGroup,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { catalogLoadSql } from '../seed/catalog-load';
import { CLIENT_ROLE, type Row, SchemaDb, SQLSTATE, sqlStateOf, tableOf } from './harness';

// Standing proof 1 for the reads of every table a command writes (docs/acceptance.md): the owner
// reads its rows, a stranger and a signed-out caller read nothing, and no client writes. What the
// write path refuses: apply-commands-access.test.ts and row-changes-access.test.ts. The effective
// privileges of every object: security-checks.test.ts.

const OWNER = TEST_ID.User;
const STRANGER = TEST_ID.OtherUser;
const owner = { role: CLIENT_ROLE.Authenticated, userId: OWNER };
const stranger = { role: CLIENT_ROLE.Authenticated, userId: STRANGER };
const signedOut = { role: CLIENT_ROLE.Anon, userId: null };
const noUser = { role: CLIENT_ROLE.Authenticated, userId: null };

const STRANGER_GROUP = testUuid(140);
const STRANGER_EXERCISE = testUuid(161);
const STRANGER_EDITS = testUuid(181);
const STRANGER_WORKOUT = testUuid(120);
const STRANGER_CARD = testUuid(121);

/** One row of each account per table, a parent before the rows that name it. */
const ROWS: Readonly<Record<TableName, readonly Row[]>> = {
  [TABLE_NAME.UserSettings]: [makeSettings(), makeSettings({ userId: STRANGER })],
  [TABLE_NAME.OwnGroups]: [makeOwnGroup(), makeOwnGroup({ id: STRANGER_GROUP, userId: STRANGER })],
  [TABLE_NAME.GroupPlaces]: [
    makeGroupPlace(),
    makeGroupPlace({ id: testUuid(141), userId: STRANGER, ownGroupId: STRANGER_GROUP }),
  ],
  [TABLE_NAME.ArchivedGroups]: [
    makeArchivedGroup(),
    makeArchivedGroup({ id: testUuid(142), userId: STRANGER, ownGroupId: STRANGER_GROUP }),
  ],
  [TABLE_NAME.Exercises]: [
    makeExercise(),
    makeExercise({ id: STRANGER_EXERCISE, userId: STRANGER }),
  ],
  [TABLE_NAME.ExerciseSets]: [
    makeExerciseSet(),
    makeExerciseSet({ id: testUuid(171), userId: STRANGER, exerciseId: STRANGER_EXERCISE }),
  ],
  // Both accounts have edited the same catalog exercise.
  [TABLE_NAME.ExerciseEdits]: [
    makeExerciseEdits(),
    makeExerciseEdits({ id: STRANGER_EDITS, userId: STRANGER }),
  ],
  [TABLE_NAME.ExerciseEditSets]: [
    makeExerciseEditSet(),
    makeExerciseEditSet({ id: testUuid(191), userId: STRANGER, editsId: STRANGER_EDITS }),
  ],
  [TABLE_NAME.ArchivedExercises]: [
    makeArchivedExercise(),
    makeArchivedExercise({ id: testUuid(196), userId: STRANGER }),
  ],
  // Both accounts have a running workout.
  [TABLE_NAME.Workouts]: [makeWorkout(), makeWorkout({ id: STRANGER_WORKOUT, userId: STRANGER })],
  [TABLE_NAME.WorkoutExercises]: [
    makeWorkoutExercise(),
    makeWorkoutExercise({
      id: STRANGER_CARD,
      userId: STRANGER,
      workoutId: STRANGER_WORKOUT,
      exerciseId: STRANGER_EXERCISE,
    }),
  ],
  [TABLE_NAME.WorkoutSets]: [
    makeWorkoutSet(),
    makeWorkoutSet({ id: testUuid(122), userId: STRANGER, workoutExerciseId: STRANGER_CARD }),
  ],
};
const TABLES = Object.keys(ROWS) as TableName[];

const writesOf = (table: string): readonly (readonly [string, string, unknown[]])[] => [
  ['insert', `insert into ${table} (user_id) values ($1)`, [OWNER]],
  ['update', `update ${table} set client_ts = client_ts where user_id = $1`, [OWNER]],
  ['delete', `delete from ${table} where user_id = $1`, [OWNER]],
  ['truncate', `truncate ${table}`, []],
];

describe('access to the tables of an account', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    for (const id of [OWNER, STRANGER]) {
      await db.admin('insert into auth.users (id) values ($1)', [id]);
    }
    await db.adminScript(catalogLoadSql(makeCatalog(1, SQUAT)));
    for (const table of TABLES) {
      for (const row of ROWS[table]) {
        await db.insert(tableOf(table), { ...row, clientTs: TEST_NOW, updatedAt: TEST_NOW });
      }
    }
  });
  afterAll(async () => db.close());

  it.each(TABLES.map(tableOf))('%s: each account reads its own row and no other', async (table) => {
    const sql = `select user_id from ${table}`;
    expect(await db.asClient(owner, sql)).toEqual([{ user_id: OWNER }]);
    expect(await db.asClient(stranger, sql)).toEqual([{ user_id: STRANGER }]);
    expect(await db.asClient(stranger, `${sql} where user_id = $1`, [OWNER])).toEqual([]);
  });

  it.each(TABLES.map(tableOf))('%s: a caller without an account reads nothing', async (table) => {
    await expect(db.asClient(signedOut, `select * from ${table}`)).rejects.toMatchObject({
      code: SQLSTATE.InsufficientPrivilege,
    });
    expect(await db.asClient(noUser, `select * from ${table}`)).toEqual([]);
  });

  it.each(
    TABLES.map(tableOf).flatMap((table) =>
      [owner, signedOut].flatMap((caller) =>
        writesOf(table).map(
          ([name, sql, params]) => [table, caller.role, name, caller, sql, params] as const,
        ),
      ),
    ),
  )('%s: %s cannot %s', async (_table, _role, _write, caller, sql, params) => {
    const failure = await db.asClient(caller, sql, params).then(
      () => 'written',
      (error: unknown) => sqlStateOf(error),
    );
    expect(failure).toBe(SQLSTATE.InsufficientPrivilege);
  });
});
