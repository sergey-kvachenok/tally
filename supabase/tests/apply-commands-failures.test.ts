import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SchemaDb, sqlStateOf } from './harness';
import { callerOf, logOf, seedAccount, send, settingsCommand, settingsRow } from './write-path';

// Acceptance 2b: a failure raised in the middle of a batch, after a command that applied, then
// the batch sent again (decisions/offline.md, "Refusal mapping"). A test-only trigger fails the
// write of the second command with the SQLSTATE a test names. A temporary class fails the whole
// call, so nothing of it stays; any other failure is apply_failed, unlogged, and the commands
// before it stay. A statement timeout: the races on a real PostgreSQL (supabase/races).

const owner = callerOf(TEST_ID.User);
const FAIL_SETTING = 'tally_test.fail_code';
const FAILING_THEME = 'steel';
const INJECT_FAILURE = [
  `
  create function public.zz_fail_on_marker() returns trigger language plpgsql as $$
  begin
    if new.theme = '${FAILING_THEME}' and pg_catalog.current_setting('${FAIL_SETTING}', true) <> '' then
      raise exception using errcode = pg_catalog.current_setting('${FAIL_SETTING}'),
        message = 'injected', detail = 'a detail the client must not see';
    end if;
    return new;
  end $$`,
  `create trigger zz_fail_on_marker before update on public.user_settings
    for each row execute function public.zz_fail_on_marker()`,
];

const batch = () => [
  settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) }),
  settingsCommand(102, { theme: FAILING_THEME }, { clientTs: testIsoAt(2) }),
];
const failWith = async (db: SchemaDb, code: string) =>
  db.admin('select pg_catalog.set_config($1, $2, false)', [FAIL_SETTING, code]);

describe('a failure in the middle of a batch', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await seedAccount(db, TEST_ID.User);
    for (const statement of INJECT_FAILURE) await db.admin(statement);
  });
  afterEach(async () => db.close());

  it.each(['40001', '40P01', '53300', '55P03'])(
    'of temporary class %s fails the call, leaves nothing, and the resend applies all',
    async (code) => {
      const before = await settingsRow(db, TEST_ID.User);
      await failWith(db, code);
      const failure = await send(db, owner, batch()).then(
        () => ({ code: 'answered', message: '', detail: undefined }),
        (error: unknown) => ({
          code: sqlStateOf(error),
          message: (error as Error).message,
          detail: (error as { detail?: unknown }).detail,
        }),
      );
      expect(failure).toEqual({ code, message: 'apply_commands failed', detail: undefined });
      expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
      expect(await logOf(db, TEST_ID.User)).toEqual([]);
      await failWith(db, '');
      expect((await send(db, owner, batch())).map((outcome) => outcome.result)).toEqual([
        COMMAND_RESULT.Applied,
        COMMAND_RESULT.Applied,
      ]);
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: FAILING_THEME });
    },
  );

  it.each(['P0001', 'XX000', '42501'])(
    'of any other class %s answers apply_failed, unlogged, keeping the commands before it',
    async (code) => {
      await failWith(db, code);
      expect(await send(db, owner, batch())).toEqual([
        {
          index: 0,
          commandId: testUuid(101),
          result: COMMAND_RESULT.Applied,
          refusalReason: null,
          duplicate: false,
        },
        {
          index: 1,
          commandId: testUuid(102),
          result: COMMAND_RESULT.Refused,
          refusalReason: SERVER_REFUSAL.ApplyFailed,
          duplicate: false,
        },
      ]);
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'night' });
      expect(await logOf(db, TEST_ID.User)).toEqual([
        { command_id: testUuid(101), refusal_reason: null },
      ]);
      await failWith(db, '');
      expect(
        (await send(db, owner, batch())).map((outcome) => [outcome.result, outcome.duplicate]),
      ).toEqual([
        [COMMAND_RESULT.Applied, true],
        [COMMAND_RESULT.Applied, false],
      ]);
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: FAILING_THEME });
    },
  );

  it.each([
    ['a defect', 'XX000'],
    ["a data class, still not the command's data", '23514'],
  ])(
    'of its log row (%s) answers apply_failed, unlogged, its write undone, the commands before it kept',
    async (_case, code) => {
      await db.admin(`create function public.zz_fail_log() returns trigger language plpgsql as $$
      begin
        if new.command_id = '${testUuid(102)}' then raise exception using errcode = '${code}'; end if;
        return new;
      end $$`);
      await db.admin(
        'create trigger zz_fail_log before insert on public.command_log for each row execute function public.zz_fail_log()',
      );
      const [first, second] = await send(db, owner, [
        settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) }),
        settingsCommand(102, { theme: 'clay' }, { clientTs: testIsoAt(2) }),
      ]);
      expect([first?.result, second?.refusalReason]).toEqual([
        COMMAND_RESULT.Applied,
        SERVER_REFUSAL.ApplyFailed,
      ]);
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'night' });
      expect(await logOf(db, TEST_ID.User)).toEqual([
        { command_id: testUuid(101), refusal_reason: null },
      ]);
    },
  );

  it('of the log row of a refusal answers apply_failed, unlogged, the commands before it kept', async () => {
    await db.admin(`create function public.zz_fail_log() returns trigger language plpgsql as $$
      begin
        if new.refusal_reason is not null then raise exception using errcode = 'XX000'; end if;
        return new;
      end $$`);
    await db.admin(
      'create trigger zz_fail_log before insert on public.command_log for each row execute function public.zz_fail_log()',
    );
    const refusedCommand = settingsCommand(102, { theme: 'clay' }, { clientTs: testIsoAt(2) });
    const [first, second] = await send(db, owner, [
      settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) }),
      { ...refusedCommand, changes: {} },
    ]);
    expect([first?.result, second?.refusalReason]).toEqual([
      COMMAND_RESULT.Applied,
      SERVER_REFUSAL.ApplyFailed,
    ]);
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(101), refusal_reason: null },
    ]);
  });
});
