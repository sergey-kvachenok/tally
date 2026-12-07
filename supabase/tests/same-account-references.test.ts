// A row references only rows of its own account (0052): every key between two user-owned
// tables is composite with user_id (found in pg_constraint, no hand list), and account B can
// point nothing at account A's rows, neither through the row-change path nor directly; A's
// own writes then still succeed.
import { type Command, updateRow, upsertRow } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  TEST_ID,
  makeNote,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount } from './command-pair';
import { SchemaDb } from './harness';
import { sendChanges } from './row-changes';

const T = TABLE_NAME;
const [A, B] = [TEST_ID.User, TEST_ID.OtherUser];
const [DEVICE_A, DEVICE_B] = [TEST_ID.Device, testUuid(5)];
const [EXERCISE_A, EXERCISE_B] = [TEST_ID.Exercise, testUuid(31)];
const [WORKOUT_A, CARD_A] = [TEST_ID.Workout, TEST_ID.Card];
const WORKOUT_B = testUuid(210);

/** Keys between two tables that both have user_id, and whether user_id pairs with user_id. */
const USER_OWNED_KEYS = `
  select c.conrelid::regclass::text as child, c.conname,
    exists (select 1 from unnest(c.conkey, c.confkey) k (child_col, parent_col)
      join pg_attribute ca on ca.attrelid = c.conrelid and ca.attnum = k.child_col
      join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = k.parent_col
      where ca.attname = 'user_id' and pa.attname = 'user_id') as same_account
  from pg_constraint c join pg_namespace n on n.oid = c.connamespace
  where c.contype = 'f' and n.nspname = 'public'
    and exists (select 1 from pg_attribute a where a.attrelid = c.conrelid
      and a.attname = 'user_id' and not a.attisdropped)
    and exists (select 1 from pg_attribute a where a.attrelid = c.confrelid
      and a.attname = 'user_id' and not a.attisdropped)`;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await addAccount(db, { userId: A, deviceIds: [DEVICE_A], exerciseId: EXERCISE_A });
  await addAccount(db, { userId: B, deviceIds: [DEVICE_B], exerciseId: EXERCISE_B });
  await sendChanges(db, A, 1, (c) => [
    upsertRow(T.Workouts, makeWorkout(), c),
    upsertRow(T.WorkoutExercises, makeWorkoutExercise(), c),
  ]);
  const workoutB = makeWorkout({ id: WORKOUT_B, userId: B, activeDeviceId: DEVICE_B });
  await sendChanges(db, B, 2, (c) => [upsertRow(T.Workouts, workoutB, c)], {
    deviceId: DEVICE_B,
  });
});
afterAll(() => db.close());

describe('same-account references: the schema', () => {
  it('every key between two user-owned tables pairs user_id with user_id', async () => {
    const keys = await db.admin<{ child: string; conname: string; same_account: boolean }>(
      USER_OWNED_KEYS,
    );
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter((key) => !key.same_account).map((key) => key.conname)).toEqual([]);
  });
});

describe("same-account references: account B's changes", () => {
  const card = (overrides: object) =>
    makeWorkoutExercise({ id: testUuid(211), userId: B, exerciseId: EXERCISE_B, ...overrides });
  it.each<[string, (c: Command) => unknown]>([
    [
      "a card in A's workout",
      (c) => upsertRow(T.WorkoutExercises, card({ workoutId: WORKOUT_A }), c),
    ],
    [
      "a card of A's exercise",
      (c) =>
        upsertRow(T.WorkoutExercises, card({ workoutId: WORKOUT_B, exerciseId: EXERCISE_A }), c),
    ],
    [
      "a set on A's card",
      (c) =>
        upsertRow(T.Sets, makeSet({ id: testUuid(212), userId: B, workoutExerciseId: CARD_A }), c),
    ],
    [
      "a note in A's workout slot",
      (c) => upsertRow(T.Notes, makeNote({ id: testUuid(213), userId: B }), c),
    ],
    [
      "A's device as the active one",
      (c) => updateRow(T.Workouts, WORKOUT_B, { activeDeviceId: DEVICE_A }, c),
    ],
    [
      "a row merged into A's exercise",
      (c) =>
        upsertRow(
          T.UserExercises,
          makeUserExercise({ id: testUuid(214), userId: B, mergedInto: EXERCISE_A }),
          c,
        ),
    ],
  ])('%s is invalid_payload', async (_, build) => {
    expect(await sendChanges(db, B, 10, (c) => [build(c)], { deviceId: DEVICE_B })).toBe(
      'invalid_payload',
    );
    await db.admin('delete from public.command_log where user_id = $1 and client_ts = $2', [
      B,
      testIsoAt(10),
    ]);
  });

  it("A's own set number and note slot stay free", async () => {
    const refusal = await sendChanges(db, A, 20, (c) => [
      upsertRow(T.Sets, makeSet({ id: testUuid(215) }), c),
      upsertRow(T.Notes, makeNote({ id: testUuid(216) }), c),
    ]);
    expect(refusal).toBeNull();
  });
});

describe('same-account references: direct writes', () => {
  // A card note of A's card: its slot is free, so only the key can refuse it.
  const note = `insert into public.notes (id, user_id, workout_id, workout_exercise_id, text,
    client_ts) values ($1, $2, $3, $4, 'x', $5)`;

  it("the API refuses account B's insert under A's workout outright", async () => {
    await expect(
      db.as(B, note, [testUuid(220), B, WORKOUT_A, CARD_A, testIsoAt(30)]),
    ).rejects.toThrow(/permission denied/);
  });

  it('even a writer that bypasses RLS cannot reference another account', async () => {
    await expect(
      db.admin(note, [testUuid(221), B, WORKOUT_A, CARD_A, testIsoAt(31)]),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.admin('update public.workouts set active_device_id = $2 where id = $1', [
        WORKOUT_B,
        DEVICE_A,
      ]),
    ).rejects.toThrow(/foreign key/);
  });

  it('deleting account A is not blocked by another account', async () => {
    await db.admin('delete from auth.users where id = $1', [A]);
    expect(await db.admin('select 1 from public.user_exercises where user_id = $1', [A])).toEqual(
      [],
    );
  });
});
