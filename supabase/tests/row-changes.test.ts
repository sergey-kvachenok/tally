import { ROW_CHANGE_OP, type RowWrite } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';
import { makeExercise, makeExerciseSet, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type Row, SchemaDb, SQLSTATE, sqlStateOf } from './harness';
import { storedRows } from './stored-rows';

// What apply_row_changes adds to the merge (merge-corpus.test.ts): whose rows it writes, in which
// order, and what it refuses. An allowlist wider than the committed one shows that the order and the
// operations come from the catalog and the list, not from these tables.

const OWNER = TEST_ID.User;
const STRANGER = TEST_ID.OtherUser;
const EXERCISES = TABLE_NAME.Exercises;
const SETS = TABLE_NAME.ExerciseSets;
const APPLY = 'select public.apply_row_changes($1, $2::timestamptz, $3::jsonb)';

type Sent = Readonly<Record<string, unknown>>;
const change = (table: TableName, op: string, id: string, fields: Sent = {}): Sent => ({
  table,
  op,
  id,
  clientTs: TEST_NOW,
  ...fields,
});
const exercise = (row: Sent = {}, id = TEST_ID.Exercise): Sent =>
  change(EXERCISES, ROW_CHANGE_OP.Upsert, id, { row: { ...makeExercise({ id }), ...row } });
const set = (row: Sent = {}, id = TEST_ID.ExerciseSet): Sent =>
  change(SETS, ROW_CHANGE_OP.Upsert, id, { row: { ...makeExerciseSet({ id }), ...row } });
const removed = (table: TableName, id: string): Sent => change(table, ROW_CHANGE_OP.Delete, id);

describe('the row changes of a command', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
    for (const id of [OWNER, STRANGER]) {
      await db.admin('insert into auth.users (id) values ($1)', [id]);
    }
  });
  afterEach(async () => db.close());

  const apply = async (caller: string, changes: readonly (Sent | RowWrite)[]): Promise<void> => {
    await db.admin(APPLY, [caller, TEST_NOW, JSON.stringify(changes)]);
  };
  const refusal = async (caller: string, changes: readonly Sent[]): Promise<string> =>
    apply(caller, changes).then(() => 'applied', sqlStateOf);
  const rows = async (): Promise<readonly Row[]> => [
    ...(await storedRows(db, EXERCISES)),
    ...(await storedRows(db, SETS)),
  ];
  const allowEverything = async (): Promise<void> => {
    await db.admin(`create or replace function public.cmd_row_change_tables()
      returns table (table_name text, ops text[]) language sql immutable set search_path = ''
      as $$ values ('exercises', array['upsert', 'update', 'delete']),
        ('exercise_sets', array['upsert', 'update', 'delete']) $$`);
  };

  it('make a parent before the rows that name it, whatever their order in the list', async () => {
    await apply(OWNER, [set({ reps: 5 }), exercise()]);
    expect(await rows()).toMatchObject([
      { ...makeExercise(), clientTs: TEST_NOW },
      { ...makeExerciseSet({ reps: 5 }), clientTs: TEST_NOW },
    ]);
  });

  it('delete the rows that name a parent before it, and all of it before anything is written', async () => {
    await allowEverything();
    await apply(OWNER, [exercise(), set()]);
    // The reference refuses a parent that goes first.
    await db.admin(`alter table public.exercise_sets drop constraint exercise_sets_exercise_id_fkey,
      add constraint exercise_sets_exercise_id_fkey foreign key (exercise_id, user_id)
        references public.exercises (id, user_id) on delete restrict`);
    await apply(OWNER, [
      removed(EXERCISES, TEST_ID.Exercise),
      removed(SETS, TEST_ID.ExerciseSet),
      exercise({}, testUuid(160)),
    ]);
    expect(await rows()).toMatchObject([{ id: testUuid(160) }]);
  });

  it('update a row by its id, only the fields named', async () => {
    await allowEverything();
    await apply(OWNER, [exercise(), set({ reps: 5 })]);
    await apply(OWNER, [
      change(SETS, ROW_CHANGE_OP.Update, TEST_ID.ExerciseSet, { patch: { position: 3 } }),
    ]);
    expect(await storedRows(db, SETS)).toMatchObject([{ reps: 5, position: 3 }]);
  });

  it('never write a row of another account, by any operation, nor name its exercise', async () => {
    await allowEverything();
    await apply(OWNER, [exercise(), set()]);
    const before = await rows();
    const mine = { userId: STRANGER };
    const other = testUuid(160);
    const attempts: readonly (readonly Sent[])[] = [
      [exercise(mine)],
      [change(EXERCISES, ROW_CHANGE_OP.Update, TEST_ID.Exercise, { patch: { name: 'Чужое' } })],
      [removed(EXERCISES, TEST_ID.Exercise)],
      [removed(SETS, TEST_ID.ExerciseSet)],
      // Its own exercise is there: only the set's id, then only its reference, is the owner's.
      [exercise(mine, other), set({ ...mine, exerciseId: other })],
      [set(mine, testUuid(170))],
      // A row that says it is the owner's.
      [exercise({ userId: OWNER }, other)],
    ];
    const answers: string[] = [];
    for (const changes of attempts) answers.push(await refusal(STRANGER, changes));
    expect(answers).toEqual([
      SQLSTATE.UniqueViolation,
      SQLSTATE.InvalidParameterValue,
      SQLSTATE.InvalidParameterValue,
      SQLSTATE.InvalidParameterValue,
      SQLSTATE.UniqueViolation,
      SQLSTATE.ForeignKeyViolation,
      SQLSTATE.InvalidParameterValue,
    ]);
    expect(await rows()).toEqual(before);
  });

  it.each([
    ['a row without one of its fields', [exercise({ name: undefined })]],
    ['a row of another id', [exercise({ id: testUuid(160) })]],
    ['an id that is no uuid', [exercise({}, 'x')]],
    [
      'an operation the table does not take',
      [
        exercise(),
        change(EXERCISES, ROW_CHANGE_OP.Update, TEST_ID.Exercise, { patch: { name: 'Жим' } }),
      ],
    ],
    [
      'a weight of more decimals than are stored',
      [exercise(), set({ weight: 1.005, weightUnit: 'kg' })],
    ],
    ['a weight without its unit', [exercise(), set({ weight: 100 })]],
    ['a number of repetitions that is not whole', [exercise(), set({ reps: 1.5 })]],
  ])('refuse %s', async (_name, changes) => {
    expect((await refusal(OWNER, changes)).slice(0, 2)).toMatch(/^2[23]$/);
    expect(await rows()).toEqual([]);
  });
});
