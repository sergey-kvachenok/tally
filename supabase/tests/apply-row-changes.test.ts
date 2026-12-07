// apply_row_changes (0051): every op on every table it writes, the order it writes in (a
// list that is not FK-safe still applies), the clocks of mergeRowChange, the one-active-
// workout mapping and atomicity. Settings, ui events and refusals:
// apply-row-changes-refusals.test.ts.
import { type Command, deleteRow, updateRow, upsertRow } from '@tally/shared/commands';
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
import { type Row, SchemaDb } from './harness';
import { sendChanges } from './row-changes';

const T = TABLE_NAME;
const A = TEST_ID.User;
const E2 = testUuid(130);
const C2 = testUuid(131);
const W2 = testUuid(132);

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await addAccount(db, { userId: A, deviceIds: [TEST_ID.Device], exerciseId: TEST_ID.Exercise });
});
afterAll(() => db.close());

const send = (n: number, build: (command: Command) => readonly unknown[]) =>
  sendChanges(db, A, n, build);

const rowOf = async (table: string, id: string, key = 'id'): Promise<Row | undefined> =>
  (await db.admin(`select * from public.${table} where ${key} = $1`, [id]))[0];

const iso = (value: unknown): string => new Date(String(value)).toISOString();

describe('apply_row_changes: each op on each table', () => {
  it('upserts rows of every table, children listed before their parents', async () => {
    const refusal = await send(1, (c) => [
      upsertRow(T.Notes, makeNote(), c),
      upsertRow(T.Sets, makeSet({ restOverrunSec: 99 }), c),
      upsertRow(T.WorkoutExercises, makeWorkoutExercise({ exerciseId: E2 }), c),
      upsertRow(T.Workouts, makeWorkout(), c),
      upsertRow(T.UserExercises, makeUserExercise({ id: E2, name: 'Squat' }), c),
    ]);
    expect(refusal).toBeNull();
    for (const [table, id] of [
      [T.Workouts, TEST_ID.Workout],
      [T.WorkoutExercises, TEST_ID.Card],
      [T.Sets, TEST_ID.Set],
      [T.Notes, TEST_ID.Note],
      [T.UserExercises, E2],
    ] as const) {
      const row = await rowOf(table, id);
      expect(row?.user_id, table).toBe(A);
      expect(iso(row?.client_ts), table).toBe(testIsoAt(1));
    }
    // A generated column is the server's own: the row's value is dropped.
    expect((await rowOf(T.Sets, TEST_ID.Set))?.rest_overrun_sec).toBe(0);
  });

  it('updates write only the patch', async () => {
    const refusal = await send(2, (c) => [
      updateRow(T.Workouts, TEST_ID.Workout, { displayUnit: 'lb' }, c),
      updateRow(T.WorkoutExercises, TEST_ID.Card, { restSec: 60 }, c),
      updateRow(T.Sets, TEST_ID.Set, { reps: 8, weightKg: 102.5 }, c),
      updateRow(T.Notes, TEST_ID.Note, { text: 'Heavy' }, c),
      updateRow(T.UserExercises, E2, { name: 'Front squat' }, c),
    ]);
    expect(refusal).toBeNull();
    expect((await rowOf(T.Workouts, TEST_ID.Workout))?.display_unit).toBe('lb');
    expect((await rowOf(T.WorkoutExercises, TEST_ID.Card))?.rest_sec).toBe(60);
    const set = await rowOf(T.Sets, TEST_ID.Set);
    expect([set?.reps, Number(set?.weight_kg), set?.set_no]).toEqual([8, 102.5, 1]);
    expect((await rowOf(T.Notes, TEST_ID.Note))?.text).toBe('Heavy');
    expect((await rowOf(T.UserExercises, E2))?.name).toBe('Front squat');
  });

  it('an update of a missing row writes nothing', async () => {
    expect(await send(3, (c) => [updateRow(T.Sets, testUuid(199), { reps: 1 }, c)])).toBeNull();
    expect(await rowOf(T.Sets, testUuid(199))).toBeUndefined();
  });

  it('a card deleted while its set moves to a new card keeps the set', async () => {
    const card = makeWorkoutExercise({ id: C2, exerciseId: TEST_ID.Exercise, position: 1 });
    const refusal = await send(4, (c) => [
      deleteRow(T.WorkoutExercises, TEST_ID.Card, c),
      upsertRow(T.WorkoutExercises, card, c),
      updateRow(T.Sets, TEST_ID.Set, { workoutExerciseId: C2 }, c),
    ]);
    expect(refusal).toBeNull();
    expect(await rowOf(T.WorkoutExercises, TEST_ID.Card)).toBeUndefined();
    const set = await rowOf(T.Sets, TEST_ID.Set);
    expect([set?.workout_exercise_id, set?.reps]).toEqual([C2, 8]);
  });

  it('deletes rows of every table, parents listed before their children', async () => {
    const refusal = await send(5, (c) => [
      deleteRow(T.UserExercises, E2, c),
      deleteRow(T.Workouts, TEST_ID.Workout, c),
      deleteRow(T.WorkoutExercises, C2, c),
      deleteRow(T.Sets, TEST_ID.Set, c),
      deleteRow(T.Notes, TEST_ID.Note, c),
    ]);
    expect(refusal).toBeNull();
    const left = await db.admin(
      `select (select count(*) from public.workouts) + (select count(*) from public.workout_exercises)
        + (select count(*) from public.sets) + (select count(*) from public.notes) as n`,
    );
    expect(Number(left[0]?.n)).toBe(0);
    expect(await rowOf(T.UserExercises, E2)).toBeUndefined();
  });
});

describe('apply_row_changes: clocks, constraints, atomicity', () => {
  const lifecycle = (n: number) => makeWorkout({ lifecycleTs: testIsoAt(n) });

  it('an older change still writes its fields; client_ts and lifecycle_ts never move back', async () => {
    expect(await send(20, (c) => [upsertRow(T.Workouts, lifecycle(20), c)])).toBeNull();
    const refusal = await send(15, (c) => [
      updateRow(T.Workouts, TEST_ID.Workout, { displayUnit: 'lb', lifecycleTs: testIsoAt(15) }, c),
    ]);
    expect(refusal).toBeNull();
    const row = await rowOf(T.Workouts, TEST_ID.Workout);
    expect([row?.display_unit, iso(row?.client_ts), iso(row?.lifecycle_ts)]).toEqual([
      'lb',
      testIsoAt(20),
      testIsoAt(20),
    ]);
    expect(await send(16, (c) => [upsertRow(T.Workouts, lifecycle(16), c)])).toBeNull();
    expect(iso((await rowOf(T.Workouts, TEST_ID.Workout))?.lifecycle_ts)).toBe(testIsoAt(20));
  });

  it('a second active workout is active_workout_exists and writes nothing', async () => {
    const refusal = await send(30, (c) => [
      upsertRow(T.WorkoutExercises, makeWorkoutExercise({ id: C2, workoutId: W2 }), c),
      upsertRow(T.Workouts, makeWorkout({ id: W2 }), c),
    ]);
    expect(refusal).toBe('active_workout_exists');
    expect(await rowOf(T.Workouts, W2)).toBeUndefined();
    expect(await rowOf(T.WorkoutExercises, C2)).toBeUndefined();
  });

  it('closing the active workout before starting the next one in the same list applies', async () => {
    const refusal = await send(31, (c) => [
      updateRow(
        T.Workouts,
        TEST_ID.Workout,
        { finishedAt: testIsoAt(31), finishKind: 'manual' },
        c,
      ),
      upsertRow(T.Workouts, makeWorkout({ id: W2 }), c),
    ]);
    expect(refusal).toBeNull();
    expect((await rowOf(T.Workouts, W2))?.finished_at).toBeNull();
  });

  it('one bad change refuses the whole list: nothing is written', async () => {
    const refusal = await send(32, (c) => [
      upsertRow(T.WorkoutExercises, makeWorkoutExercise({ id: C2, workoutId: W2 }), c),
      upsertRow(T.Sets, makeSet({ id: testUuid(160), workoutExerciseId: C2, setNo: 0 }), c),
    ]);
    expect(refusal).toBe('invalid_payload');
    expect(await rowOf(T.WorkoutExercises, C2)).toBeUndefined();
  });
});
