// Last write wins by clientTs on the server exactly as mergeRowChange does on the phone: a
// command older than the row writes its own fields only and never moves the clock back.
import { COMMAND_KIND, type Command } from '@tally/shared/commands';
import { DEFAULT_OVERTIME_SIGNAL_SEC, LOCALE, THEME_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  type MemoryModel,
  TEST_ID,
  TEST_NOW,
  makeCommand,
  makeWorkoutExercise,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, at, runBoth, seedCard } from './command-pair';
import { addSetPayload, logSetPayload, setRef, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const A = TEST_ID.User;
const S = testUuid(48);

let db: SchemaDb;
let model: MemoryModel;

const apply = async (command: Command): Promise<void> => {
  const { memory, server } = await runBoth(db, model, command);
  expect([memory, server.result], command.kind).toEqual([null, 'applied']);
};

const clocks = async (table: string, key: string, id: string) =>
  (
    await db.admin<{ client_ts: string; updated_at: string }>(
      `select client_ts::text, updated_at::text from public.${table} where ${key} = $1`,
      [id],
    )
  )[0]!;

const isoOf = async (table: string, key: string, id: string): Promise<string> =>
  new Date((await clocks(table, key, id)).client_ts).toISOString();

beforeAll(async () => {
  db = await SchemaDb.create();
  model = await addAccount(db, {
    userId: A,
    deviceIds: [TEST_ID.Device, TEST_ID.OtherDevice],
    exerciseId: TEST_ID.Exercise,
  });
  // An account created at the test's clock, so command clocks are newer than the row's.
  await db.admin('update public.user_settings set client_ts = $1', [TEST_NOW]);
  await apply(
    makeCommand(K.StartWorkout, startWorkoutPayload(TEST_ID.Workout, testIsoAt(100)), at(100)),
  );
  await seedCard(db, model, makeWorkoutExercise({ clientTs: testIsoAt(100) }));
  await apply(makeCommand(K.AddSet, addSetPayload(S, 1), at(101)));
  await apply(makeCommand(K.LogSet, logSetPayload(S, testIsoAt(110)), at(110)));
});
afterAll(() => db.close());

describe('LWW on sets', () => {
  it('an older EditSet after a newer one changes only its own fields', async () => {
    await apply(makeCommand(K.EditSet, { ...setRef(S), reps: 9 }, at(200)));
    await apply(makeCommand(K.EditSet, { ...setRef(S), weightKg: 70 }, at(150)));
    const rows = await db.admin(
      'select reps, weight_kg::float8 as weight from public.sets where id = $1',
      [S],
    );
    expect(rows).toEqual([{ reps: 9, weight: 70 }]);
  });

  it('the older command never moves the row clock back', async () => {
    expect(await isoOf('sets', 'id', S)).toBe(testIsoAt(200));
  });

  it('an older command of the same field still writes it, as mergeRowChange does', async () => {
    await apply(makeCommand(K.EditSet, { ...setRef(S), reps: 7 }, at(160)));
    expect(model.getSet(S)?.reps).toBe(7);
    expect(await db.admin('select reps from public.sets where id = $1', [S])).toEqual([
      { reps: 7 },
    ]);
  });

  it('a newer command moves the clock forward', async () => {
    await apply(makeCommand(K.StartSet, { ...setRef(S), startedAt: testIsoAt(105) }, at(210)));
    expect(await isoOf('sets', 'id', S)).toBe(testIsoAt(210));
  });
});

describe('LWW on workouts', () => {
  it('an older ClaimWorkout moves the device but not the clock', async () => {
    await apply(
      makeCommand(
        K.ClaimWorkout,
        { workoutId: TEST_ID.Workout, activeDeviceId: TEST_ID.OtherDevice },
        at(300),
      ),
    );
    await apply(
      makeCommand(
        K.ClaimWorkout,
        { workoutId: TEST_ID.Workout, activeDeviceId: TEST_ID.Device },
        at(250),
      ),
    );
    const rows = await db.admin('select active_device_id from public.workouts where id = $1', [
      TEST_ID.Workout,
    ]);
    expect(rows).toEqual([{ active_device_id: TEST_ID.Device }]);
    expect(await isoOf('workouts', 'id', TEST_ID.Workout)).toBe(testIsoAt(300));
  });
});

describe('LWW on user_settings (client_ts from 0014)', () => {
  it('every account has a settings clock', async () => {
    const rows = await db.admin<{ n: number }>(
      'select count(*)::int as n from public.user_settings where client_ts is null',
    );
    expect(rows[0]?.n).toBe(0);
  });

  it('UpdateSettings moves client_ts to the command clock and stamps updated_at', async () => {
    const before = await clocks('user_settings', 'user_id', A);
    await apply(makeCommand(K.UpdateSettings, { theme: THEME_NAME.Night }, at(400)));
    const after = await clocks('user_settings', 'user_id', A);
    expect(new Date(after.client_ts).toISOString()).toBe(testIsoAt(400));
    expect(after.updated_at).not.toBe(before.updated_at);
  });

  it('an older UpdateSettings writes its own fields and keeps the newer theme and clock', async () => {
    await apply(
      makeCommand(K.UpdateSettings, { locale: LOCALE.En, displayUnit: WEIGHT_UNIT.Lb }, at(350)),
    );
    const rows = await db.admin(
      'select theme, locale, display_unit from public.user_settings where user_id = $1',
      [A],
    );
    expect(rows).toEqual([{ theme: 'night', locale: 'en', display_unit: 'lb' }]);
    expect(await isoOf('user_settings', 'user_id', A)).toBe(testIsoAt(400));
  });

  it('the overtime signal starts at its default, turns off (null) and back on', async () => {
    const read = async () =>
      (
        await db.admin<{ overtime_signal_sec: number | null }>(
          'select overtime_signal_sec from public.user_settings where user_id = $1',
          [A],
        )
      )[0]?.overtime_signal_sec;
    expect(await read()).toBe(DEFAULT_OVERTIME_SIGNAL_SEC);
    await apply(makeCommand(K.UpdateSettings, { overtimeSignalSec: null }, at(410)));
    expect(await read()).toBeNull();
    await apply(makeCommand(K.UpdateSettings, { overtimeSignalSec: 15 }, at(420)));
    expect(await read()).toBe(15);
  });

  it('the server and the phone agree after the out-of-order commands', async () => {
    expect(await serverDomainState(db, A)).toEqual(model.domainState());
  });
});
