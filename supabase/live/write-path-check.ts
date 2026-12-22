import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { testIsoAt, testUuid } from '@tally/shared/testing';
import { z } from 'zod';

import { CALL_FAILURE } from '../../apps/mobile/src/lib/sync/server-call';
import { SERVER_SCHEMA } from '../schema/server-schema';
import { sqlLiteral } from '../schema/sql-text';
import { failingTrigger, FAILING_THEME } from '../tests/fail-on-marker';
import { SETTINGS_TABLE, SQLSTATE } from '../tests/harness';
import {
  aimedAtRowOf,
  FAILED_BATCH_MESSAGE,
  phoneSettingsRow,
  settingsCommand,
  settingsDifferences,
} from '../tests/write-path';
import { CheckError, expect, printableCode, printableReason } from './check-error';
import { createLiveAccount, type LiveAccount, readOutcomes, signedOutClient } from './live-account';
import {
  beginRecord,
  type LiveRun,
  PROBE_SCHEMA,
  proveSameProject,
  recordAccount,
  refuseBesideAnother,
  removeLeftRun,
  removeRun,
  RUN_LIMIT_MS,
} from './live-run';
import { type LiveTarget, resolveLiveTarget } from './live-target';
import { type ProjectSql, projectSql } from './project-sql';
import { probeRequestSize } from './size-probe';

// The checks of the write path only a real project can show (docs/setup.md, "After the first
// deployment", items 5 and 8), run by hand (scripts/check-live-write-path.mjs): two fresh accounts
// through the project's real API. What it makes, it removes on every way out; what an earlier killed
// run left, it removes first (live-run.ts). It prints no id, address, token or answer.

/** lock_not_available: a temporary failure (decisions/offline.md, "Refusal mapping"). */
const INJECTED_SQLSTATE = '55P03';

export type LiveCheckDeps = {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly isLocal: boolean;
  readonly print: (line: string) => void;
  /** Whether the run was asked to stop: asked before every call but the cleaning up. */
  readonly isStopped: () => boolean;
  /** Milliseconds of a clock, for the limits of a run. */
  readonly now: () => number;
  /** A fresh uuid, the id of the run. */
  readonly runId: string;
};

type Context = {
  readonly target: LiveTarget;
  readonly sql: ProjectSql;
  readonly run: LiveRun;
  readonly now: () => number;
  readonly print: (line: string) => void;
  readonly stopIfAsked: () => void;
};

/** Everything the server holds of an account, as text two of which can be compared. */
const holdings = async (sql: ProjectSql, account: LiveAccount): Promise<string> => {
  const user = sqlLiteral(account.userId);
  const rowsOf = (table: string) =>
    `(select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) || pg_catalog.jsonb_build_object('xmin', t.xmin::text)
       order by pg_catalog.to_jsonb(t)::text) from ${table} t where t.user_id = ${user})`;
  const tables = [
    SETTINGS_TABLE,
    ...['devices', 'account_phones', 'command_log'].map((name) => `${SERVER_SCHEMA}.${name}`),
  ];
  const [row] = await sql.query(
    'what the server holds of an account',
    `select pg_catalog.jsonb_build_array(${tables.map(rowsOf).join(', ')})::text as held`,
  );
  const held = z.string().safeParse(row?.held);
  if (!held.success) throw new CheckError('expected: what the server holds of an account');
  return held.data;
};

/** Installs, for the writes of `account` alone, the failure and the record of the time limit. */
const inject = async (sql: ProjectSql, account: LiveAccount): Promise<void> => {
  const isAccount = `new.user_id = ${sqlLiteral(account.userId)}`;
  const statements = [
    `create table ${PROBE_SCHEMA}.seen (statement_timeout text not null)`,
    `create function ${PROBE_SCHEMA}.record() returns trigger language plpgsql set search_path = '' as $$
     begin
       insert into ${PROBE_SCHEMA}.seen values (pg_catalog.current_setting('statement_timeout'));
       return new;
     end $$`,
    `create trigger zz_live_check_record before update on ${SETTINGS_TABLE}
       for each row when (${isAccount}) execute function ${PROBE_SCHEMA}.record()`,
    ...failingTrigger({
      schema: PROBE_SCHEMA,
      when: isAccount,
      code: sqlLiteral(INJECTED_SQLSTATE),
    }),
  ];
  await sql.run('inject the failure', `do $live$ begin ${statements.join(';\n')}; end $live$`);
};

/** A command of the account, the n-th in time. */
const commandOf = (
  { userId, deviceId }: LiveAccount,
  n: number,
  patch: Parameters<typeof settingsCommand>[1],
) => settingsCommand(n, patch, { userId, deviceId, clientTs: testIsoAt(n) });

const sent = async (account: LiveAccount, commands: readonly unknown[]) => {
  const call = await account.send(commands);
  if (!call.ok) {
    throw new CheckError(`expected: an answer to the batch (it failed: ${call.failure})`);
  }
  return readOutcomes(commands, call.data);
};

const readSettings = async (account: LiveAccount, ofUser?: string) => {
  const all = account.client.from(TABLE_NAME.UserSettings).select('*');
  const { data, error } = await (ofUser === undefined ? all : all.eq('user_id', ofUser));
  if (error !== null) {
    throw new CheckError(`expected: a readable table (code ${printableCode(error.code)})`);
  }
  const rows = z.array(z.record(z.string(), z.unknown())).safeParse(data);
  if (!rows.success) throw new CheckError('expected: rows of the table');
  return rows.data;
};

const checkRegistration = async (
  { print }: Context,
  accounts: readonly (readonly [LiveAccount, Readonly<Record<string, unknown>>])[],
) => {
  for (const [account, row] of accounts) {
    expect(await account.register(row), 'the phone is the open one');
  }
  for (const [account, row] of accounts) {
    const rows = await readSettings(account);
    expect(rows.length === 1, 'a read of the table gives one row');
    const differing = settingsDifferences(rows[0] ?? {}, row);
    expect(differing.length === 0, `the row sent; differs in ${differing.join(', ')}`);
  }
  print('ok        registration makes each settings row from the row sent');
};

const checkReads = async (context: Context, a: LiveAccount, b: LiveAccount) => {
  expect((await readSettings(a, b.userId)).length === 0, "nothing of the other account's row");
  expect((await readSettings(b, a.userId)).length === 0, "nothing of the other account's row");
  const signedOut = signedOutClient(context.target, context.stopIfAsked);
  const { error } = await signedOut.from(TABLE_NAME.UserSettings).select('*');
  expect(error?.code === SQLSTATE.InsufficientPrivilege, 'a signed-out read is refused');
  context.print("ok        a read gives the caller's row only, and nothing signed out");
};

const checkBatch = async ({ sql, print }: Context, a: LiveAccount) => {
  const batch = [commandOf(a, 1, { theme: 'night' }), commandOf(a, 2, { weightUnit: 'lb' })];
  const isApplied = (duplicate: boolean) => (outcome: { result: string; duplicate: boolean }) =>
    outcome.result === COMMAND_RESULT.Applied && outcome.duplicate === duplicate;
  const first = await sent(a, batch);
  expect(first.length === batch.length && first.every(isApplied(false)), 'the batch applies');
  const [row] = await readSettings(a);
  expect(row?.theme === 'night' && row.weight_unit === 'lb', 'the row holds what was sent');
  print('ok        a batch applies');
  const before = await holdings(sql, a);
  const again = await sent(a, batch);
  expect(again.length === batch.length && again.every(isApplied(true)), 'duplicates');
  expect((await holdings(sql, a)) === before, 'a resend changes nothing');
  print('ok        a resend answers duplicates and changes nothing');
};

const checkForeignRow = async ({ sql, print }: Context, a: LiveAccount, b: LiveAccount) => {
  const before = await holdings(sql, b);
  const [outcome] = await sent(a, [aimedAtRowOf(commandOf(a, 3, { theme: 'clay' }), b.userId)]);
  expect(outcome?.refusalReason === SERVER_REFUSAL.InvalidPayload, SERVER_REFUSAL.InvalidPayload);
  expect((await holdings(sql, b)) === before, 'the other account is as it was');
  print("ok        a change aimed at the other account's row is refused and changes nothing there");
};

/** The body as JSON; null when it is none. */
const jsonOf = (body: string | undefined): unknown => {
  try {
    return JSON.parse(body ?? 'null');
  } catch {
    return null;
  }
};

/** The whole body of a failed call: nothing of SQL's own text beside the SQLSTATE. */
const failedBodySchema = z.strictObject({
  code: z.literal(INJECTED_SQLSTATE),
  message: z.literal(FAILED_BATCH_MESSAGE),
  details: z.null(),
  hint: z.null(),
});

const checkFailure = async ({ sql, print }: Context, a: LiveAccount) => {
  const before = await holdings(sql, a);
  const call = await a.send([
    commandOf(a, 4, { theme: 'clay' }),
    commandOf(a, 5, { theme: FAILING_THEME }),
    commandOf(a, 6, { theme: 'chalk' }),
  ]);
  expect(!call.ok && call.failure === CALL_FAILURE.Http, 'the batch fails with an error status');
  expect(
    failedBodySchema.safeParse(jsonOf(a.lastExchange()?.body)).success,
    'a SQLSTATE and the fixed message, no detail',
  );
  expect((await holdings(sql, a)) === before, 'a failed batch leaves nothing applied');
  print(
    `ok        a failure in the middle answers ${INJECTED_SQLSTATE} (status ` +
      `${String(a.lastExchange()?.status)}) and the fixed message, and leaves nothing applied`,
  );
};

const recordTimeout = async ({ sql, print }: Context) => {
  const rows = await sql.query(
    'the statement timeout of a batch',
    `select distinct statement_timeout from ${PROBE_SCHEMA}.seen`,
  );
  const seen = rows.map((row) => String(row.statement_timeout)).join(', ');
  expect(seen !== '', 'a batch recorded its statement_timeout');
  print(`recorded  statement_timeout inside a batch of authenticated: ${seen}`);
};

/** A fresh account of the run: the run knows it at once, the server from its record on. */
const signUp = async ({ target, run, stopIfAsked }: Context, deviceId: string) => {
  const account = await createLiveAccount(target, deviceId, stopIfAsked);
  run.made.push(account.userId);
  return account;
};

const check = async (context: Context): Promise<void> => {
  const { sql, run, print } = context;
  await refuseBesideAnother(sql);
  const a = await signUp(context, testUuid(1));
  // Until this holds, nothing is removed, recorded or injected.
  await proveSameProject(sql, a.userId);
  if (await removeLeftRun(sql, context.now)) print('ok        what an earlier run left is removed');
  await beginRecord(sql, run, a.userId);
  const b = await signUp(context, testUuid(2));
  await recordAccount(sql, b.userId);
  print('ok        two fresh anonymous accounts');
  await checkRegistration(context, [
    [a, phoneSettingsRow(a.userId, { locale: 'pl', theme: 'clay', defaultRestSec: 45 })],
    [b, phoneSettingsRow(b.userId, { locale: 'en', timerSignal: 'sound' })],
  ]);
  await checkReads(context, a, b);
  await inject(sql, a);
  await checkBatch(context, a);
  await checkForeignRow(context, a, b);
  await checkFailure(context, a);
  await recordTimeout(context);
  await probeRequestSize(a, sql, print);
};

/** Runs the check; false when it failed or left something behind. It never rejects. */
export const runLiveCheck = async (deps: LiveCheckDeps): Promise<boolean> => {
  const { print, now } = deps;
  const failed = (what: string, error: unknown) => {
    print(`FAILED    ${what}: ${printableReason(error)}`);
    return false;
  };
  let target: LiveTarget;
  try {
    target = resolveLiveTarget(deps.env, deps.isLocal);
  } catch (error) {
    return failed('target', error);
  }
  const run: LiveRun = { id: deps.runId, made: [] };
  const limit = now() + RUN_LIMIT_MS;
  const stopReason = () => {
    if (deps.isStopped()) return 'stopped';
    return now() > limit ? 'took too long' : null;
  };
  const stopIfAsked = () => {
    const reason = stopReason();
    if (reason !== null) throw new CheckError(reason);
  };
  const direct = projectSql(target.projectRef);
  const sql: ProjectSql = {
    run: (label, text) =>
      Promise.resolve()
        .then(stopIfAsked)
        .then(() => direct.run(label, text)),
    query: (label, text) =>
      Promise.resolve()
        .then(stopIfAsked)
        .then(() => direct.query(label, text)),
  };
  let isOk = true;
  try {
    await check({ target, sql, run, now, print, stopIfAsked });
  } catch (error) {
    const reason = stopReason();
    isOk = failed('check', reason === null ? error : new CheckError(reason));
  }
  try {
    await removeRun(direct, run, now);
    print('ok        everything the run made is removed');
  } catch (error) {
    isOk = failed('cleaning up (a later run removes what is on its record)', error);
  }
  return isOk;
};
