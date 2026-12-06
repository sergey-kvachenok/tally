// apply_commands under errors that are not refusals: temporary ones fail the batch so the
// phone retries, any other one is apply_failed and unlogged, so a resend applies.
import { COMMAND_KIND, type Command, REFUSAL_REASON } from '@tally/shared/commands';
import { TEST_ID, makeCommand, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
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
