// apply_commands and the caller: identity and account state, batch limits, grants and RLS on
// command_log, server-only data checks, and the SQL lists that must equal the shared ones.
import {
  COMMAND_KIND,
  REFUSAL_REASON,
  SERVER_KINDS,
  SERVER_ONLY_REFUSAL_REASONS,
} from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { TEST_ID, makeCommand, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MAX_COMMANDS_PER_BATCH } from '../functions/apply_commands/constants.ts';
import { at } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { T0, insertDevice } from './fixtures';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const A = TEST_ID.User;
const B = TEST_ID.OtherUser;
const B_DEVICE = testUuid(5);
const BLOCKED = testUuid(6);
const DELETED = testUuid(7);
const W = TEST_ID.Workout;
/** The migrations of the command layer (0015 onwards). */

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  for (const user of [A, B, BLOCKED, DELETED]) await db.createUser(user);
  await insertDevice(db, A, TEST_ID.Device);
  await insertDevice(db, B, B_DEVICE);
  await db.admin(`update public.profiles set status = 'blocked' where id = $1`, [BLOCKED]);
  await db.admin('update public.profiles set deleted_at = $2 where id = $1', [DELETED, T0]);
  await db.applyCommands(A, [makeCommand(K.StartWorkout, startWorkoutPayload(W, T0), at(100))]);
});
afterAll(() => db.close());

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

describe('sync_pull_bound', () => {
  it('a signed-in user reads a bound no later than now; anon cannot', async () => {
    const rows = await db.as<{ early: boolean }>(
      A,
      'select public.sync_pull_bound() <= now() as early',
    );
    expect(rows).toEqual([{ early: true }]);
    await db.admin('set role anon');
    await expect(db.pg.query('select public.sync_pull_bound()')).rejects.toThrow(
      /permission denied/,
    );
    await db.admin('reset role');
  });
});

describe('sync_pull_bound: its owner', () => {
  it('refuses loudly when the owner cannot read other sessions', async () => {
    const [owner] = await db.admin<{ name: string }>('select current_user as name');
    await db.admin('create role bound_owner nologin');
    await db.admin('alter function public.sync_pull_bound() owner to bound_owner');
    await expect(db.admin('select public.sync_pull_bound()')).rejects.toThrow(/pg_read_all_stats/);
    await db.admin(`alter function public.sync_pull_bound() owner to ${owner?.name ?? ''}`);
    await db.admin('drop role bound_owner');
  });
});

describe('apply functions: server-only data checks', () => {
  it('StartWorkout from a device the account never registered is device_not_registered', async () => {
    const start = {
      ...makeCommand(K.StartWorkout, startWorkoutPayload(testUuid(13), T0), at(350)),
      deviceId: testUuid(8),
    };
    const { results } = await db.applyCommands(B, [start]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.DeviceNotRegistered);
  });

  it("ClaimWorkout to another account's device is device_not_registered", async () => {
    const claim = makeCommand(K.ClaimWorkout, { workoutId: W, activeDeviceId: B_DEVICE }, at(351));
    const { results } = await db.applyCommands(A, [claim]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.DeviceNotRegistered);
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

  it('the SQL kinds are exactly the shared SERVER_KINDS (implemented, not local)', async () => {
    const rows = await db.admin<{ kinds: string[] }>(
      'select public.cmd_implemented_kinds() as kinds',
    );
    expect([...(rows[0]?.kinds ?? [])].sort()).toEqual([...SERVER_KINDS].sort());
  });

  it('every refusal code the SQL returns is a shared code, server-only ones included', async () => {
    // The functions as the migrations leave them: a later migration may redefine one and drop
    // a code an earlier version returned.
    const rows = await db.admin<{ src: string }>(
      `select string_agg(p.prosrc, E'\\n') as src from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and (p.proname like 'apply\\_%' or p.proname like 'cmd\\_%')`,
    );
    const sql = rows[0]?.src ?? '';
    const codes = new Set(
      [...sql.matchAll(/(?:return|then|:=|cmd_result\(c -> 'commandId',)\s+'([a-z_]+)'/g)].map(
        (m) => m[1],
      ),
    );
    const known: readonly string[] = [
      ...Object.values(REFUSAL_REASON),
      ...Object.values(COMMAND_RESULT),
    ];
    expect([...codes].filter((code) => code !== undefined && !known.includes(code))).toEqual([]);
    expect(SERVER_ONLY_REFUSAL_REASONS.filter((code) => !codes.has(code))).toEqual([]);
    expect(codes.size).toBeGreaterThan(15);
  });
});
