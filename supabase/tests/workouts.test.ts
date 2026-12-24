import {
  cardSettingsShape,
  TABLE_NAME,
  type TableName,
  workoutSetSchema,
} from '@tally/shared/model';
import {
  makeCatalog,
  makeExercise,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { catalogLoadSql } from '../seed/catalog-load';
import { type Row, SchemaDb, SQLSTATE, sqlStateOf, tableOf } from './harness';

// What the tables of the workouts refuse, what a delete takes along and what stops it: references stay
// inside an account, a card names one exercise, and an account has one running workout.

const CLOCKS = { clientTs: TEST_NOW, updatedAt: TEST_NOW };
const CHECK_VIOLATION = '23514';
const NOT_NULL_VIOLATION = '23502';
const WRITTEN = 'written';
const STRANGER = TEST_ID.OtherUser;
const STRANGER_EXERCISE = testUuid(161);
const STRANGER_WORKOUT = testUuid(120);
const STRANGER_CARD = testUuid(121);
const { Exercises, Workouts, WorkoutExercises, WorkoutSets } = TABLE_NAME;

describe('the tables of the workouts', () => {
  let db: SchemaDb | undefined;
  const ready = (): SchemaDb => {
    if (db === undefined) throw new Error('no database');
    return db;
  };
  const write = (table: TableName, row: Row): Promise<string> =>
    ready()
      .insert(tableOf(table), { ...row, ...CLOCKS })
      .then(() => WRITTEN, sqlStateOf);
  const remove = (table: TableName, id: string): Promise<string> =>
    ready()
      .admin(`delete from ${tableOf(table)} where id = $1`, [id])
      .then(() => 'deleted', sqlStateOf);
  const countOf = async (table: TableName): Promise<unknown> =>
    (await ready().admin(`select count(*)::int as n from ${tableOf(table)}`))[0]?.n;

  /** Two accounts, each with an own exercise and a workout; the first one's has a card with a set. */
  beforeEach(async () => {
    if (db === undefined) {
      db = await SchemaDb.create();
      await db.adminScript(catalogLoadSql(makeCatalog(1, SQUAT)));
    }
    await db.admin('delete from auth.users');
    for (const id of [TEST_ID.User, STRANGER]) {
      await db.admin('insert into auth.users (id) values ($1)', [id]);
    }
    const theirs = { userId: STRANGER };
    for (const [table, row] of [
      [Exercises, makeExercise()],
      [Exercises, makeExercise({ ...theirs, id: STRANGER_EXERCISE })],
      [Workouts, makeWorkout()],
      [Workouts, makeWorkout({ ...theirs, id: STRANGER_WORKOUT })],
      [WorkoutExercises, makeWorkoutExercise()],
      [
        WorkoutExercises,
        makeWorkoutExercise({
          ...theirs,
          id: STRANGER_CARD,
          workoutId: STRANGER_WORKOUT,
          exerciseId: STRANGER_EXERCISE,
        }),
      ],
      [WorkoutSets, makeWorkoutSet()],
    ] as const) {
      expect(await write(table, row)).toBe(WRITTEN);
    }
  });
  afterAll(async () => db?.close());

  it('hold one running workout per account, and any number of finished ones', async () => {
    const second = makeWorkout({ id: testUuid(130) });
    expect(await write(Workouts, second)).toBe(SQLSTATE.UniqueViolation);
    expect(await write(Workouts, { ...second, finishedAt: TEST_NOW })).toBe(WRITTEN);
    const third = makeWorkout({ id: testUuid(131), finishedAt: TEST_NOW });
    expect(await write(Workouts, third)).toBe(WRITTEN);
  });

  it.each([
    ['a workout', { workoutId: STRANGER_WORKOUT }],
    ['an exercise', { exerciseId: STRANGER_EXERCISE }],
  ])('refuse a card with %s of another account', async (_name, fields) => {
    const row = makeWorkoutExercise({ id: testUuid(132), position: 1, ...fields });
    expect(await write(WorkoutExercises, row)).toBe(SQLSTATE.ForeignKeyViolation);
  });

  it('refuse a set of a card of another account', async () => {
    const row = makeWorkoutSet({ id: testUuid(133), workoutExerciseId: STRANGER_CARD });
    expect(await write(WorkoutSets, row)).toBe(SQLSTATE.ForeignKeyViolation);
  });

  it('take a card of exactly one exercise there is, any number of times', async () => {
    const row = (fields: Row) => ({ ...makeWorkoutExercise({ id: testUuid(134) }), ...fields });
    const squat = { exerciseSlug: SQUAT.slug };
    expect(await write(WorkoutExercises, row(squat))).toBe(CHECK_VIOLATION);
    expect(await write(WorkoutExercises, row({ exerciseId: null }))).toBe(CHECK_VIOLATION);
    const unknown = { exerciseId: null, exerciseSlug: 'flying' };
    expect(await write(WorkoutExercises, row(unknown))).toBe(SQLSTATE.ForeignKeyViolation);
    expect(await write(WorkoutExercises, row({ exerciseId: null, ...squat }))).toBe(WRITTEN);
    // The same exercise at the same place: the places are the commands' rule.
    expect(await write(WorkoutExercises, row({ id: testUuid(135) }))).toBe(WRITTEN);
  });

  it.each([
    ['weightUnit', 'lb', true],
    ['weightUnit', null, false],
    ['distanceUnit', 'm', false],
    ['weightStep', 110, true],
    ['weightStep', null, false],
    ['ownWeightStep', 0, false],
  ] as const)('a card with %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(cardSettingsShape[field].safeParse(value).success).toBe(ok);
    const row = { ...makeWorkoutExercise({ id: testUuid(136) }), [field]: value };
    const refusal = value === null ? NOT_NULL_VIOLATION : CHECK_VIOLATION;
    expect(await write(WorkoutExercises, row)).toBe(ok ? WRITTEN : refusal);
  });

  it('take no card whose own step is chosen and is not there', async () => {
    const row = makeWorkoutExercise({ id: testUuid(137), usesOwnWeightStep: true });
    expect(await write(WorkoutExercises, row)).toBe(CHECK_VIOLATION);
  });

  it.each([
    ['weight', -660, true],
    ['weight', 102.505, false],
    ['reps', 0, false],
    ['timeSec', 5, true],
    ['position', 50, false],
    ['doneAt', null, true],
    ['doneAt', TEST_NOW, true],
  ] as const)('a set with %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(workoutSetSchema.shape[field].safeParse(value).success).toBe(ok);
    const row = { ...makeWorkoutSet({ id: testUuid(138) }), [field]: value };
    expect(await write(WorkoutSets, row)).toBe(ok ? WRITTEN : CHECK_VIOLATION);
  });

  it('keep an exercise a card names, until the card is gone', async () => {
    expect(await remove(Exercises, TEST_ID.Exercise)).toBe(SQLSTATE.ForeignKeyViolation);
    expect(await remove(WorkoutExercises, TEST_ID.WorkoutExercise)).toBe('deleted');
    expect(await countOf(WorkoutSets)).toBe(0);
    expect(await remove(Exercises, TEST_ID.Exercise)).toBe('deleted');
  });

  it('lose the cards and the sets of a deleted workout, and no other', async () => {
    expect(await remove(Workouts, TEST_ID.Workout)).toBe('deleted');
    expect([await countOf(WorkoutExercises), await countOf(WorkoutSets)]).toEqual([1, 0]);
    expect(await countOf(Exercises)).toBe(2);
  });
});
