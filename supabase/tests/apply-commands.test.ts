// The apply_commands dispatcher: ordering, idempotency, per-command atomicity, the caller's
// identity, grants and RLS on command_log, server-only data checks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  COMMAND_KIND,
  type Command,
  IMPLEMENTED_KINDS,
  REFUSAL_REASON,
} from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { TEST_ID, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MAX_COMMANDS_PER_BATCH } from '../functions/apply_commands/constants.ts';
import { at } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  startWorkoutPayload,
} from './command-payloads';
import { T0, insertDevice, insertExercise, insertWorkoutExercise } from './fixtures';
import { MIGRATIONS_DIR, SchemaDb } from './harness';

const K = COMMAND_KIND;
const A = TEST_ID.User;
const B = TEST_ID.OtherUser;
const B_DEVICE = testUuid(5);
const BLOCKED = testUuid(6);
const DELETED = testUuid(7);
const W = TEST_ID.Workout;
/** Refusal codes only the server can give: registration and unexpected errors. */
const SERVER_ONLY_REFUSALS = ['device_not_registered', 'apply_failed'];

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  for (const user of [A, B, BLOCKED, DELETED]) await db.createUser(user);
  await insertDevice(db, A, TEST_ID.Device);
  await insertDevice(db, B, B_DEVICE);
  await insertExercise(db, A, { id: TEST_ID.Exercise, type: 'weight_reps' });
  await db.admin(`update public.profiles set status = 'blocked' where id = $1`, [BLOCKED]);
  await db.admin('update public.profiles set deleted_at = $2 where id = $1', [DELETED, T0]);
});
afterAll(() => db.close());

const logCount = async (): Promise<number> =>
  (await db.admin<{ n: number }>('select count(*)::int as n from public.command_log'))[0]!.n;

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
    expect(results.map((r) => r.refusalReason ?? r.result)).toEqual(['apply_failed', 'applied']);
    expect(await db.admin('select id from public.sets where id = $1', [set])).toEqual([
      { id: set },
    ]);
  });
});

const CALL = 'select public.apply_commands($1::jsonb)';

describe('apply_commands: the caller', () => {
  it('refuses a call without a signed-in user', async () => {
    await expect(db.admin(CALL, ['[]'])).rejects.toThrow(/not_authenticated/);
  });

  it.each([
    ['a blocked account', BLOCKED],
    ['a deleted account', DELETED],
  ])('%s cannot apply anything', async (_, user) => {
    await expect(db.as(user, CALL, ['[]'])).rejects.toThrow(/user_not_active/);
  });

  it('refuses a body that is not an array of commands', async () => {
    await expect(db.as(A, CALL, ['{"commands": []}'])).rejects.toThrow(/invalid_batch/);
  });

  it('refuses a batch over the cap', async () => {
    const tooMany = JSON.stringify(Array.from({ length: MAX_COMMANDS_PER_BATCH + 1 }, () => ({})));
    await expect(db.as(A, CALL, [tooMany])).rejects.toThrow(/batch_too_large/);
  });

  it('the cap equals the Edge Function cap', async () => {
    const rows = await db.admin<{ n: number }>('select public.cmd_max_batch() as n');
    expect(rows[0]?.n).toBe(MAX_COMMANDS_PER_BATCH);
  });
});

describe('command_log and the apply functions are server-only', () => {
  it('the owner reads own log rows, a stranger none of them', async () => {
    const own = await db.as<{ n: number }>(A, 'select count(*)::int as n from public.command_log');
    const stranger = await db.as<{ n: number }>(
      B,
      'select count(*)::int as n from public.command_log where user_id = $1',
      [A],
    );
    expect(own[0]?.n).toBeGreaterThan(0);
    expect(stranger[0]?.n).toBe(0);
  });

  it('a client cannot write command_log directly', async () => {
    const insert = `insert into public.command_log (command_id, user_id, device_id, kind, source, priority, client_ts, result, payload)
      values ($1, $2, $2, 'LogSet', 'ui', 'normal', now(), 'applied', '{}')`;
    await expect(db.as(A, insert, [testUuid(340), A])).rejects.toThrow(/permission denied/);
  });

  it.each([
    ['apply_start_workout', `select public.apply_start_workout($1, $1, now(), '{}')`],
    ['cmd_apply_one', `select public.cmd_apply_one($1, '{}')`],
  ])('a client cannot call %s directly', async (_, sql) => {
    await expect(db.as(A, sql, [A])).rejects.toThrow(/permission denied/);
  });
});

describe('apply functions: server-only data checks', () => {
  it('StartWorkout from a device the account never registered is device_not_registered', async () => {
    const start = {
      ...makeCommand(K.StartWorkout, startWorkoutPayload(testUuid(13), T0), at(350)),
      deviceId: testUuid(8),
    };
    const { results } = await db.applyCommands(B, [start]);
    expect(results[0]?.refusalReason).toBe('device_not_registered');
  });

  it("ClaimWorkout to another account's device is device_not_registered", async () => {
    const claim = makeCommand(K.ClaimWorkout, { workoutId: W, activeDeviceId: B_DEVICE }, at(351));
    const { results } = await db.applyCommands(A, [claim]);
    expect(results[0]?.refusalReason).toBe('device_not_registered');
  });

  it("StartWorkout from another account's template is invalid_payload", async () => {
    const template = testUuid(70);
    await db.admin(
      `insert into public.templates (id, user_id, name, client_ts) values ($1, $2, 'Push', $3)`,
      [template, A, T0],
    );
    const start = makeCommand(
      K.StartWorkout,
      { ...startWorkoutPayload(testUuid(13), T0), templateId: template },
      { ...at(352), deviceId: B_DEVICE },
    );
    const { results } = await db.applyCommands(B, [start]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.InvalidPayload);
  });

  it('the SQL kinds are exactly the shared IMPLEMENTED_KINDS', async () => {
    const rows = await db.admin<{ kinds: string[] }>(
      'select public.cmd_implemented_kinds() as kinds',
    );
    expect([...(rows[0]?.kinds ?? [])].sort()).toEqual([...IMPLEMENTED_KINDS].sort());
  });

  it('every refusal code the SQL returns is a shared code or a documented server-only one', () => {
    const sql = [
      '0015_command_helpers',
      '0016_apply_workout_commands',
      '0017_apply_set_commands',
      '0018_apply_set_rows_and_settings',
      '0019_apply_commands',
    ]
      .map((name) => readFileSync(join(MIGRATIONS_DIR, `${name}.sql`), 'utf8'))
      .join('\n');
    const codes = new Set(
      [...sql.matchAll(/(?:return|then|:=|cmd_result\(c -> 'commandId',)\s+'([a-z_]+)'/g)].map(
        (m) => m[1],
      ),
    );
    const known: readonly string[] = [
      ...Object.values(REFUSAL_REASON),
      ...Object.values(COMMAND_RESULT),
      ...SERVER_ONLY_REFUSALS,
    ];
    expect([...codes].filter((code) => code !== undefined && !known.includes(code))).toEqual([]);
    expect(codes.size).toBeGreaterThan(15);
  });
});
