import { EXERCISE_NAME_MAX_LENGTH, exerciseEditsSchema, TABLE_NAME } from '@tally/shared/model';
import {
  makeCatalog,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeOwnGroup,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { catalogLoadSql } from '../seed/catalog-load';
import { type Row, SchemaDb, SQLSTATE, sqlStateOf, tableOf } from './harness';

// What the tables of the edits of a catalog exercise add to those of an own one (exercises.test.ts has
// the domains they share): a name that may be missing, the flags that tell "edited to none" from "not
// edited", one row per account and exercise, and the references.

const CLOCKS = { clientTs: TEST_NOW, updatedAt: TEST_NOW };
const EDITS = tableOf(TABLE_NAME.ExerciseEdits);
const SETS = tableOf(TABLE_NAME.ExerciseEditSets);

describe('the tables of the edits of a catalog exercise', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    for (const id of [TEST_ID.User, TEST_ID.OtherUser]) {
      await db.admin('insert into auth.users (id) values ($1)', [id]);
    }
    await db.insert(tableOf(TABLE_NAME.OwnGroups), { ...makeOwnGroup(), ...CLOCKS });
    await db.adminScript(catalogLoadSql(makeCatalog(1, SQUAT)));
  });
  afterAll(async () => db.close());

  it.each([
    ['name', null, true],
    ['name', 'я'.repeat(EXERCISE_NAME_MAX_LENGTH), true],
    ['name', 'я'.repeat(EXERCISE_NAME_MAX_LENGTH + 1), false],
    ['name', ' ', false],
    ['type', null, true],
    ['type', 'swim', false],
  ] as const)('%s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseEditsSchema.shape[field].safeParse(value).success).toBe(ok);
    expect(await db.accepts(EDITS, { ...makeExerciseEdits(), ...CLOCKS, [field]: value })).toBe(ok);
  });

  it.each([
    ['a muscle group', { muscleGroup: 'chest' }, { changesGroup: true }],
    ['an own group', { ownGroupId: TEST_ID.OwnGroup }, { changesGroup: true }],
    ['equipment', { equipment: 'cable' }, { changesEquipment: true }],
    [
      'the own equipment',
      { usesOwnEquipment: true, ownEquipment: 'x' },
      { changesEquipment: true },
    ],
    ['a distance to record', { recordsDistance: true }, { changesCardioFields: true }],
    ['a time to record', { recordsTime: true }, { changesCardioFields: true }],
    ['repetitions to record', { recordsReps: true }, { changesCardioFields: true }],
  ] as const)('hold %s only as an edit; an edit may be to none', async (_name, value, flag) => {
    const row = { ...makeExerciseEdits(), ...CLOCKS };
    expect(await db.accepts(EDITS, { ...row, ...value })).toBe(false);
    expect(await db.accepts(EDITS, { ...row, ...value, ...flag })).toBe(true);
    expect(await db.accepts(EDITS, { ...row, ...flag })).toBe(true);
  });

  it('hold one row per account and exercise, of an exercise the catalog has', async () => {
    const refusal = (table: string, row: Row): Promise<string> =>
      db.insert(table, { ...row, ...CLOCKS }).then(() => 'written', sqlStateOf);
    expect(await refusal(EDITS, makeExerciseEdits({ exerciseSlug: 'flying' }))).toBe(
      SQLSTATE.ForeignKeyViolation,
    );
    expect(await refusal(EDITS, makeExerciseEdits())).toBe('written');
    expect(await refusal(EDITS, makeExerciseEdits({ id: testUuid(181) }))).toBe(
      SQLSTATE.UniqueViolation,
    );
    const other = { id: testUuid(182), userId: TEST_ID.OtherUser };
    expect(await refusal(EDITS, makeExerciseEdits(other))).toBe('written');
    // A set may not name the row of another account.
    expect(await refusal(SETS, makeExerciseEditSet({ userId: TEST_ID.OtherUser }))).toBe(
      SQLSTATE.ForeignKeyViolation,
    );
  });
});
