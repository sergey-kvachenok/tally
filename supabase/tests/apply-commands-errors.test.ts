// apply_commands under errors that are not refusals: temporary ones fail the batch so the
// phone retries, any other one is apply_failed and unlogged, so a resend applies.
import { COMMAND_KIND, type Command, REFUSAL_REASON } from '@tally/shared/commands';
import { TEST_ID, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import { logSetPayload } from './command-payloads';
import { insertDevice } from './fixtures';
import { SchemaDb } from './harness';

const A = TEST_ID.User;
/** SQLSTATE of a serialization failure (class 40, transaction rollback). */
const SERIALIZATION_FAILURE = '40001';

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(A);
  await insertDevice(db, A, TEST_ID.Device);
});
afterAll(() => db.close());

const settings = (n: number, theme: string): Command =>
  makeCommand(COMMAND_KIND.UpdateSettings, { theme } as never, at(n));

const logged = async (commandId: string): Promise<number> => {
  const rows = await db.admin<{ n: number }>(
    'select count(*)::int as n from public.command_log where command_id = $1',
    [commandId],
  );
  return rows[0]?.n ?? 0;
};

const theme = async (): Promise<unknown> =>
  (await db.admin('select theme from public.user_settings where user_id = $1', [A]))[0];

/** Every update of user_settings raises; errcode null = a plain error (P0001). */
const failSettings = async (errcode: string | null): Promise<void> => {
  const using = errcode === null ? '' : ` using errcode = '${errcode}'`;
  await db.admin(`create function public.test_fail() returns trigger language plpgsql as
    $$ begin raise exception 'forced'${using}; end $$`);
  await db.admin(`create trigger test_fail before update on public.user_settings
    for each row execute function public.test_fail()`);
};

const healSettings = async (): Promise<void> => {
  await db.admin('drop trigger test_fail on public.user_settings');
  await db.admin('drop function public.test_fail()');
};

describe('apply_commands: temporary errors', () => {
  it('a serialization failure fails the whole batch and logs nothing', async () => {
    await db.applyCommands(A, [settings(100, 'clay')]);
    await failSettings(SERIALIZATION_FAILURE);
    const call = db.applyCommands(A, [settings(101, 'steel')]);
    await expect(call).rejects.toThrow(/forced/);
    await healSettings();
    expect(await logged(testUuid(101))).toBe(0);
    expect(await theme()).toEqual({ theme: 'clay' });
  });

  it('the retried batch applies once the error is gone', async () => {
    const { results } = await db.applyCommands(A, [settings(101, 'steel')]);
    expect(results).toEqual([{ commandId: testUuid(101), result: 'applied' }]);
    expect(await theme()).toEqual({ theme: 'steel' });
  });
});

describe('apply_commands: other errors', () => {
  it('a plain error is apply_failed and not logged', async () => {
    await failSettings(null);
    const { results } = await db.applyCommands(A, [settings(110, 'night')]);
    await healSettings();
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.ApplyFailed);
    expect(await logged(testUuid(110))).toBe(0);
  });

  it('a resend of the failed command applies once the error is gone', async () => {
    const { results } = await db.applyCommands(A, [settings(110, 'night')]);
    expect(results).toEqual([{ commandId: testUuid(110), result: 'applied' }]);
    expect(await theme()).toEqual({ theme: 'night' });
    expect(await logged(testUuid(110))).toBe(1);
  });
});

/** A log row written by another (concurrent) batch before this one inserts its own. */
const preLog = async (command: Command, payload: unknown): Promise<void> => {
  await db.admin(
    `insert into public.command_log (command_id, user_id, device_id, kind, source, priority,
       client_ts, result, payload) values ($1, $2, $3, $4, 'ui', 'normal', $5, 'applied', $6)`,
    [command.commandId, A, TEST_ID.Device, command.kind, command.clientTs, payload],
  );
};

describe('apply_commands: the log row is inserted atomically', () => {
  it('the same command in two batches applies once, then answers its replay', async () => {
    const command = settings(120, 'chalk');
    const first = await db.applyCommands(A, [command]);
    const second = await db.applyCommands(A, [command]);
    expect([first.results[0], second.results[0]]).toEqual([
      { commandId: testUuid(120), result: 'applied' },
      { commandId: testUuid(120), result: 'applied', duplicate: true },
    ]);
    expect(await logged(testUuid(120))).toBe(1);
  });

  it('a row logged by a concurrent batch answers the replay, not an error', async () => {
    const command = settings(121, 'clay');
    await preLog(command, command);
    const { results } = await db.applyCommands(A, [command, settings(122, 'steel')]);
    expect(results).toEqual([
      { commandId: testUuid(121), result: 'applied', duplicate: true },
      { commandId: testUuid(122), result: 'applied' },
    ]);
  });

  it('a concurrent row with another payload is command_id_reused', async () => {
    const command = settings(123, 'night');
    await preLog(command, settings(123, 'clay'));
    const { results } = await db.applyCommands(A, [command]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.CommandIdReused);
    expect(await theme()).toEqual({ theme: 'steel' });
  });
});

describe('apply_commands: the log row is inserted once, with its final result', () => {
  it('Realtime (an insert trigger) sees a refused command as refused with its reason', async () => {
    await db.admin('create table public.test_inserted (command_id uuid, result text, reason text)');
    await db.admin(`create function public.test_record() returns trigger language plpgsql as
      $$ begin insert into public.test_inserted values (new.command_id, new.result,
        new.refusal_reason); return new; end $$`);
    await db.admin(`create trigger test_record after insert on public.command_log
      for each row execute function public.test_record()`);
    const refused = makeCommand(
      COMMAND_KIND.LogSet,
      logSetPayload(testUuid(98), testIsoAt(130)),
      at(130),
    );
    await db.applyCommands(A, [refused, settings(131, 'clay')]);
    await db.admin('drop trigger test_record on public.command_log');
    const rows = await db.admin('select * from public.test_inserted order by command_id');
    expect(rows).toEqual([
      { command_id: testUuid(130), result: 'refused', reason: REFUSAL_REASON.SetNotFound },
      { command_id: testUuid(131), result: 'applied', reason: null },
    ]);
  });
});
