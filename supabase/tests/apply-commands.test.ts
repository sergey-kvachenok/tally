// The apply_commands dispatcher: ordering, results, idempotency, per-command atomicity.
import { COMMAND_KIND, type Command, REFUSAL_REASON } from '@tally/shared/commands';
import { TEST_ID, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  startWorkoutPayload,
} from './command-payloads';
import { insertDevice, insertExercise, insertWorkoutExercise } from './fixtures';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const A = TEST_ID.User;
const B = TEST_ID.OtherUser;
const B_DEVICE = testUuid(5);
const W = TEST_ID.Workout;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  for (const user of [A, B]) await db.createUser(user);
  await insertDevice(db, A, TEST_ID.Device);
  await insertDevice(db, B, B_DEVICE);
  await insertExercise(db, A, { id: TEST_ID.Exercise, type: 'weight_reps' });
});
afterAll(() => db.close());

const logCount = async (): Promise<number> => {
  const rows = await db.admin<{ n: number }>('select count(*)::int as n from public.command_log');
  return rows[0]?.n ?? 0;
};

const settings = (n: number, patch: Record<string, unknown>): Command =>
  makeCommand(K.UpdateSettings, patch as never, at(n));

describe('apply_commands: order and results', () => {
  const batch = [
    makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(302)), at(302)),
    makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(300)), at(300)),
    settings(301, { soundEnabled: false }),
  ];

  it('applies a batch in clientTs order whatever order it arrives in', async () => {
    const { results } = await db.applyCommands(A, batch);
    expect(results).toEqual(
      [300, 301, 302].map((n) => ({ commandId: testUuid(n), result: 'applied' })),
    );
  });

  it('logs every command with the whole envelope as the audit payload', async () => {
    const rows = await db.admin('select * from public.command_log where command_id = $1', [
      testUuid(300),
    ]);
    expect(rows[0]).toMatchObject({
      user_id: A,
      device_id: TEST_ID.Device,
      kind: K.StartWorkout,
      source: 'ui',
      priority: 'normal',
      result: 'applied',
      refusal_reason: null,
      payload: batch[1],
    });
  });

  it('a replay of the same batch is a duplicate and writes nothing', async () => {
    const before = await logCount();
    const { results } = await db.applyCommands(A, batch);
    expect(results.every((r) => r.duplicate === true && r.result === 'applied')).toBe(true);
    expect(await logCount()).toBe(before);
  });

  it('a refusal in the middle does not stop the commands after it', async () => {
    const { results } = await db.applyCommands(A, [
      settings(310, { theme: 'clay' }),
      makeCommand(K.LogSet, logSetPayload(testUuid(98), testIsoAt(311)), at(311)),
      settings(312, { theme: 'steel' }),
    ]);
    expect(results.map((r) => r.refusalReason ?? r.result)).toEqual([
      'applied',
      'set_not_found',
      'applied',
    ]);
    const rows = await db.admin('select theme from public.user_settings where user_id = $1', [A]);
    expect(rows).toEqual([{ theme: 'steel' }]);
  });

  it('a replayed refused command answers its stored refusal', async () => {
    const refused = makeCommand(K.LogSet, logSetPayload(testUuid(98), testIsoAt(311)), at(311));
    const { results } = await db.applyCommands(A, [refused]);
    expect(results[0]).toEqual({
      commandId: testUuid(311),
      result: 'refused',
      refusalReason: 'set_not_found',
      duplicate: true,
    });
  });

  it('logs a refused command with its reason', async () => {
    const rows = await db.admin(
      'select result, refusal_reason from public.command_log where command_id = $1',
      [testUuid(311)],
    );
    expect(rows).toEqual([{ result: 'refused', refusal_reason: 'set_not_found' }]);
  });
});

describe('apply_commands: idempotency by command id', () => {
  it('the same id with a different payload is command_id_reused and changes nothing', async () => {
    const reused = settings(301, { soundEnabled: true });
    const { results } = await db.applyCommands(A, [reused]);
    expect(results[0]).toEqual({
      commandId: testUuid(301),
      result: 'refused',
      refusalReason: REFUSAL_REASON.CommandIdReused,
    });
    const rows = await db.admin(
      'select sound_enabled from public.user_settings where user_id = $1',
      [A],
    );
    expect(rows).toEqual([{ sound_enabled: false }]);
  });

  it("another account's command id is command_id_reused for the stranger", async () => {
    const copy = { ...settings(301, { soundEnabled: false }), deviceId: B_DEVICE };
    const { results } = await db.applyCommands(B, [copy]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.CommandIdReused);
  });

  it('a kind without an applier is refused kind_not_implemented and logged', async () => {
    const pause = {
      ...settings(320, { soundEnabled: true }),
      kind: K.PauseWorkout,
      payload: { workoutId: W },
    };
    const { results } = await db.applyCommands(A, [pause]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.KindNotImplemented);
    const rows = await db.admin('select result from public.command_log where command_id = $1', [
      testUuid(320),
    ]);
    expect(rows).toEqual([{ result: 'refused' }]);
  });

  it('an envelope the log cannot hold is refused and not logged', async () => {
    const before = await logCount();
    const { results } = await db.applyCommands(A, [
      { ...settings(321, { theme: 'night' }), commandId: 'abc' },
      42,
    ]);
    expect(results).toEqual([
      { result: 'refused', refusalReason: 'invalid_payload' },
      { commandId: 'abc', result: 'refused', refusalReason: 'invalid_payload' },
    ]);
    expect(await logCount()).toBe(before);
  });
});

describe('apply_commands: one transaction per command', () => {
  it('a failure after the first write rolls back that command only', async () => {
    const card = testUuid(22);
    const set = testUuid(47);
    await insertWorkoutExercise(db, A, card, W, TEST_ID.Exercise, 1);
    // The fixture's clock is later than the commands'; the discard must not meet a later write.
    await db.admin('update public.workout_exercises set client_ts = $2 where id = $1', [
      card,
      testIsoAt(320),
    ]);
    await db.applyCommands(A, [makeCommand(K.ReopenWorkout, { workoutId: W }, at(330))]);
    await db.applyCommands(A, [makeCommand(K.AddSet, addSetPayload(set, 1, card), at(331))]);
    await db.admin(`create function public.test_refuse() returns trigger language plpgsql as
      $$ begin raise exception 'workouts are kept'; end $$`);
    await db.admin(`create trigger test_refuse before delete on public.workouts
      for each row execute function public.test_refuse()`);
    const { results } = await db.applyCommands(A, [
      makeCommand(K.DiscardWorkout, { workoutId: W }, at(332)),
      settings(333, { theme: 'night' }),
    ]);
    await db.admin('drop trigger test_refuse on public.workouts');
    await db.admin('drop function public.test_refuse()');
    expect(results.map((r) => r.refusalReason ?? r.result)).toEqual([
      REFUSAL_REASON.ApplyFailed,
      'applied',
    ]);
    expect(await db.admin('select id from public.sets where id = $1', [set])).toEqual([
      { id: set },
    ]);
  });
});
