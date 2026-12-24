import {
  GROUP_NAME_MAX_LENGTH,
  NO_GROUP,
  ownGroupSchema,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';
import {
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeExerciseEdits,
  makeGroupPlace,
  makeOwnGroup,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { catalogLoadSql } from '../seed/catalog-load';
import { type Row, SchemaDb, SQLSTATE, sqlStateOf, tableOf } from './harness';

// What the tables of the groups refuse, and the references to an own group: exactly one group per row,
// one row per account and group, and no group of another account.

const CLOCKS = { clientTs: TEST_NOW, updatedAt: TEST_NOW };
const CHECK_VIOLATION = '23514';
const CHEST = { ...NO_GROUP, muscleGroup: 'chest' } as const;
const STRANGER_GROUP = testUuid(140);
const WRITTEN = 'written';

describe('the tables of the groups', () => {
  let db: SchemaDb | undefined;
  const write = (table: TableName, row: Row): Promise<string> => {
    if (db === undefined) throw new Error('no database');
    return db.insert(tableOf(table), { ...row, ...CLOCKS }).then(() => WRITTEN, sqlStateOf);
  };
  /** Two accounts, each with an own group. */
  beforeEach(async () => {
    if (db === undefined) {
      db = await SchemaDb.create();
      await db.adminScript(catalogLoadSql(makeCatalog(1, SQUAT)));
    }
    await db.admin('delete from auth.users');
    for (const id of [TEST_ID.User, TEST_ID.OtherUser]) {
      await db.admin('insert into auth.users (id) values ($1)', [id]);
    }
    await write(TABLE_NAME.OwnGroups, makeOwnGroup());
    const stranger = { id: STRANGER_GROUP, userId: TEST_ID.OtherUser };
    await write(TABLE_NAME.OwnGroups, makeOwnGroup(stranger));
  });
  afterAll(async () => db?.close());

  it.each([
    ['г'.repeat(GROUP_NAME_MAX_LENGTH), true],
    ['г'.repeat(GROUP_NAME_MAX_LENGTH + 1), false],
    ['', false],
    [' \u00a0', false],
  ])('a name %j: accepted %s by both', async (name, ok) => {
    expect(ownGroupSchema.shape.name.safeParse(name).success).toBe(ok);
    const row = makeOwnGroup({ id: testUuid(143), name });
    expect(await write(TABLE_NAME.OwnGroups, row)).toBe(ok ? WRITTEN : CHECK_VIOLATION);
  });

  it.each([
    [TABLE_NAME.GroupPlaces, makeGroupPlace],
    [TABLE_NAME.ArchivedGroups, makeArchivedGroup],
  ] as const)('%s: a row is about exactly one group, and each has one row', async (table, make) => {
    expect(await write(table, make(NO_GROUP))).toBe(CHECK_VIOLATION);
    expect(await write(table, make({ muscleGroup: 'chest' }))).toBe(CHECK_VIOLATION);
    expect(await write(table, make())).toBe(WRITTEN);
    expect(await write(table, make({ id: testUuid(144) }))).toBe(SQLSTATE.UniqueViolation);
    expect(await write(table, make({ id: testUuid(145), ...CHEST }))).toBe(WRITTEN);
    expect(await write(table, make({ id: testUuid(146), ...CHEST }))).toBe(
      SQLSTATE.UniqueViolation,
    );
    // The other muscle groups, and the same one of another account.
    expect(await write(table, make({ id: testUuid(147), ...CHEST, muscleGroup: 'lats' }))).toBe(
      WRITTEN,
    );
    const stranger = { id: testUuid(148), userId: TEST_ID.OtherUser };
    expect(await write(table, make({ ...stranger, ...CHEST }))).toBe(WRITTEN);
  });

  it.each([
    [TABLE_NAME.GroupPlaces, makeGroupPlace],
    [TABLE_NAME.ArchivedGroups, makeArchivedGroup],
    [TABLE_NAME.Exercises, makeExercise],
    [
      TABLE_NAME.ExerciseEdits,
      (fields: typeof NO_GROUP) => makeExerciseEdits({ ...fields, changesGroup: true }),
    ],
  ] as const)('%s: names an own group of its account only', async (table, make) => {
    const named = (ownGroupId: string) => write(table, make({ ...NO_GROUP, ownGroupId }));
    expect(await named(STRANGER_GROUP)).toBe(SQLSTATE.ForeignKeyViolation);
    expect(await named(testUuid(149))).toBe(SQLSTATE.ForeignKeyViolation);
    expect(await named(TEST_ID.OwnGroup)).toBe(WRITTEN);
    // A group something names is not deleted; with the account all of it goes.
    const remove = `delete from ${tableOf(TABLE_NAME.OwnGroups)} where id = $1`;
    expect(await db?.admin(remove, [TEST_ID.OwnGroup]).then(() => WRITTEN, sqlStateOf)).toBe(
      SQLSTATE.ForeignKeyViolation,
    );
    await db?.admin('delete from auth.users where id = $1', [TEST_ID.User]);
    expect(await db?.admin(`select id from ${tableOf(table)}`)).toEqual([]);
  });

  it.each([
    [TABLE_NAME.Exercises, makeExercise()],
    [TABLE_NAME.ExerciseEdits, { ...makeExerciseEdits(), changesGroup: true }],
  ])('%s: one is in a single group', async (table, row) => {
    const both = { ...CHEST, ownGroupId: TEST_ID.OwnGroup };
    expect(await write(table, { ...row, ...both })).toBe(CHECK_VIOLATION);
  });
});
