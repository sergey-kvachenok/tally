// Two phones of one account work offline on the same workout and their outboxes reach the
// server in either order (decisions/commands.md, merge rules): every command applies, the
// server ends where the shared appliers end, no set is lost and neither phone keeps a row the
// server does not have.
import { COMMAND_KIND, type Command } from '@tally/shared/commands';
import { PHONE_ONLY_TABLES, type TableName } from '@tally/shared/model';
import {
  type MemoryModel,
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { type Account, CLOCK, accountTwin, addAccount, at, serverRefusal } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const [D1, D2] = [TEST_ID.Device, TEST_ID.OtherDevice];
const CATALOG = testUuid(90);
const ACCOUNT: Account = {
  userId: TEST_ID.User,
  deviceIds: [D1, D2],
  exerciseId: TEST_ID.Exercise,
  catalogIds: [CATALOG],
};
const W = TEST_ID.Workout;
const [C, C1, C2, C3] = [TEST_ID.Card, testUuid(26), testUuid(27), testUuid(28)];
const [E1, E2] = [testUuid(35), testUuid(36)];
const [S1, S11, S12, S21] = [testUuid(141), testUuid(142), testUuid(143), testUuid(144)];
const on = (device: string, n: number) => ({ ...at(n), deviceId: device });
const logOn = (setId: string, card: string, n: number) => ({
  ...logSetPayload(setId, testIsoAt(n)),
  workoutExerciseId: card,
});
const touch = (id: string, stepKg = 2.5) =>
  upsertExercisePayload(id, { catalogId: CATALOG, name: null, stepKg });

/** Online before the phones split: the workout and card C with set S1. */
const BASE: Command[] = [
  makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), on(D1, 100)),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C, 0, { sets: [makeCardSet({ id: S1 })] }),
    on(D1, 101),
  ),
];

/** Phone 1 offline: touches the catalog exercise, adds C1 with two sets, logs, reorders. */
const PHONE_1: Command[] = [
  makeCommand(K.UpsertExercise, touch(E1), on(D1, 200)),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C1, 1, {
      exerciseId: E1,
      sets: [makeCardSet({ id: S11 }), makeCardSet({ id: S12, setNo: 2 })],
    }),
    on(D1, 201),
  ),
  makeCommand(K.LogSet, logOn(S11, C1, 202), on(D1, 202)),
  makeCommand(K.ReorderExercise, { workoutId: W, order: [C1, C], source: 'auto' }, on(D1, 203)),
  makeCommand(K.LogSet, logOn(S1, C, 204), on(D1, 204)),
];

/** Phone 2 offline: touches the same catalog exercise, adds C2 and C3, reorders, notes. */
const PHONE_2: Command[] = [
  makeCommand(K.UpsertExercise, touch(E2, 1), on(D2, 205)),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C2, 1, { exerciseId: E2, sets: [makeCardSet({ id: S21 })] }),
    on(D2, 206),
  ),
  makeCommand(K.LogSet, logOn(S21, C2, 207), on(D2, 207)),
  makeCommand(K.AddExercise, addExercisePayload(C3, 7), on(D2, 208)),
  makeCommand(K.ReorderExercise, { workoutId: W, order: [C, C2], source: 'manual' }, on(D2, 209)),
  makeCommand(
    K.AddNote,
    { noteId: testUuid(76), workoutId: W, workoutExerciseId: C2, text: 'Seat 3' },
    on(D2, 210),
  ),
];

const replay = (model: MemoryModel, commands: readonly Command[]): (string | null)[] =>
  commands.map((command) => {
    const result = model.execute(command, CLOCK);
    return result.ok ? null : result.refusal;
  });

/** Every non-phone-only row of a state as `table:id`. */
const rowKeys = (state: ReturnType<MemoryModel['domainState']>): Set<string> =>
  new Set(
    (Object.entries(state) as [TableName, readonly Record<string, unknown>[]][])
      .filter(([table]) => !PHONE_ONLY_TABLES.has(table))
      .flatMap(([table, rows]) => rows.map((row) => `${table}:${String(row.id ?? row.userId)}`)),
  );

describe.each([
  ['phone 1 first', [PHONE_1, PHONE_2]],
  ['phone 2 first', [PHONE_2, PHONE_1]],
] as const)('two devices offline, %s', (_, batches) => {
  it('every command applies and the server ends where the shared appliers end', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      await db.admin(
        `insert into public.catalog_exercises (id, slug, type, equipment, default_step_kg,
           default_step_lb, catalog_version) values ($1, 'bench-press', 'weight_reps', 'barbell', 2.5, 5, 1)`,
        [CATALOG],
      );
      const [phone1, phone2, twin] = [
        accountTwin(ACCOUNT),
        accountTwin(ACCOUNT),
        accountTwin(ACCOUNT),
      ];
      for (const model of [phone1, phone2, twin]) expect(replay(model, BASE)).toEqual([null, null]);
      await db.applyCommands(ACCOUNT.userId, BASE);
      expect(replay(phone1, PHONE_1).every((r) => r === null)).toBe(true);
      expect(replay(phone2, PHONE_2).every((r) => r === null)).toBe(true);
      for (const batch of batches) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(batch.map(() => null));
        expect(replay(twin, batch).every((r) => r === null)).toBe(true);
      }
      const server = await serverDomainState(db, ACCOUNT.userId);
      expect(server).toEqual(twin.domainState());
      const sets = await db.admin<{ id: string }>('select id from public.sets order by id');
      expect(sets.map((row) => row.id)).toEqual([S1, S11, S12, S21]);
      const cards = await db.admin<{ exercise_id: string }>(
        'select distinct exercise_id from public.workout_exercises where id = any ($1)',
        [[C1, C2]],
      );
      expect(cards).toHaveLength(1);
      const positions = await db.admin<{ position: number }>(
        'select position from public.workout_exercises where workout_id = $1 order by position',
        [W],
      );
      expect(positions.map((row) => row.position)).toEqual([0, 1, 2, 3]);
      // The later first touch (phone 2, step 1 kg) wins on the live row in both orders.
      const live = await db.admin<{ step_kg: string }>(
        'select step_kg from public.user_exercises where catalog_id = $1 and merged_into is null',
        [CATALOG],
      );
      expect(live.map((row) => Number(row.step_kg))).toEqual([1]);
      const serverRows = rowKeys(server);
      for (const phone of [phone1, phone2]) {
        expect([...rowKeys(phone.domainState())].filter((key) => !serverRows.has(key))).toEqual([]);
      }
    } finally {
      await db.close();
    }
  });
});
