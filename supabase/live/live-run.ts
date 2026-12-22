import { uuidSchema } from '@tally/shared/model';
import { z } from 'zod';

import { sqlLiteral } from '../schema/sql-text';
import { CheckError, expect, printableReason } from './check-error';
import { type ProjectSql, SQL_CALL_TIMEOUT_MS } from './project-sql';

// The record a run of the live check keeps on the server, written as `postgres`: that it runs, and
// the accounts it made. It is the only thing cleaning up goes by, so what an account says of itself
// (its metadata is the client's) can never get it deleted, and a run that was killed is still cleaned
// up by the next one. The record is in the schema that holds whatever the check injects; creating
// that schema is also the lock: of two runs that start at once, one fails to. Two runs that recover the
// same record at once are not kept apart: the check is run one at a time (docs/setup.md).

export const PROBE_SCHEMA = 'zz_live_check';
const RUN_TABLE = `${PROBE_SCHEMA}.run`;
const ACCOUNT_TABLE = `${PROBE_SCHEMA}.account`;

/** A run stops itself at its next call after this long. */
export const RUN_LIMIT_MS = 4 * 60_000;
/** Cleaning up tries a failed step again until this long after it began. */
const CLEANUP_LIMIT_MS = 3 * 60_000;
const STEP_ATTEMPTS = 3;
/**
 * After this long no run can still be at work: its limit, its cleaning up, and the call in flight at
 * the end of each (a call to the API ends within two SQL limits). A record this old was left behind.
 */
const ABANDONED_AFTER_MS = RUN_LIMIT_MS + CLEANUP_LIMIT_MS + 3 * SQL_CALL_TIMEOUT_MS;

/** A run in progress: its id and the accounts it signed up, recorded on the server or not yet. */
export type LiveRun = { readonly id: string; readonly made: string[] };

type Clock = () => number;

const listOf = (ids: readonly string[]): string =>
  `(${ids.map((id) => `${sqlLiteral(id)}::uuid`).join(', ')})`;

const countSchema = z.tuple([z.object({ n: z.coerce.number().int().nonnegative() })]);

const count = async (sql: ProjectSql, label: string, from: string): Promise<number> => {
  const rows = await sql.query(label, `select pg_catalog.count(*)::text as n from ${from}`);
  const parsed = countSchema.safeParse(rows);
  if (!parsed.success) throw new CheckError(`expected: a count of ${label}`);
  return parsed.data[0].n;
};

/** How many of the accounts the SQL sees: those the API made in this very project. */
const countAccounts = async (sql: ProjectSql, ids: readonly string[]): Promise<number> =>
  ids.length === 0
    ? 0
    : count(
        sql,
        'the accounts of the run',
        `auth.users where is_anonymous and id in ${listOf(ids)}`,
      );

const recordSchema = z.tuple([z.object({ id: uuidSchema, state: z.enum(['going', 'left']) })]);

/** The run the server has a record of: `left` when it ended or nobody can still be at it. */
const readRecord = async (sql: ProjectSql): Promise<{ id: string; isLeft: boolean } | null> => {
  const tables = await count(
    sql,
    'the record of a run',
    `pg_catalog.pg_class where oid = pg_catalog.to_regclass(${sqlLiteral(RUN_TABLE)})`,
  );
  if (tables === 0) return null;
  const age = `pg_catalog.now() - started_at > interval '${String(ABANDONED_AFTER_MS)} ms'`;
  const rows = await sql.query(
    'the state of a run',
    `select id::text as id, case when is_ended or ${age} then 'left' else 'going' end as state
     from ${RUN_TABLE}`,
  );
  const parsed = recordSchema.safeParse(rows);
  if (!parsed.success) throw new CheckError('expected: the record of one run');
  return { id: parsed.data[0].id, isLeft: parsed.data[0].state === 'left' };
};

/** Refuses to start beside a run that may still be at work; changes nothing. */
export const refuseBesideAnother = async (sql: ProjectSql): Promise<void> => {
  const record = await readRecord(sql);
  if (record !== null && !record.isLeft) {
    const minutes = Math.ceil(ABANDONED_AFTER_MS / 60_000);
    throw new CheckError(
      `refused: another run is at work, or was killed less than ${String(minutes)} minutes ago`,
    );
  }
};

/** Proves the account the API just made is one the SQL sees: both reach one project. */
export const proveSameProject = async (sql: ProjectSql, userId: string): Promise<void> => {
  expect((await countAccounts(sql, [userId])) === 1, 'the API and the SQL reach one project');
};

/** Records an account the run made. */
export const recordAccount = (sql: ProjectSql, userId: string): Promise<void> =>
  sql.run('record an account', `insert into ${ACCOUNT_TABLE} values (${sqlLiteral(userId)})`);

/** Makes the record of the run with its first account; fails when another run's is there. */
export const beginRecord = (sql: ProjectSql, run: LiveRun, firstUser: string): Promise<void> =>
  sql.run(
    'start the record of the run, unless another run just did',
    `do $live$ begin
       create schema ${PROBE_SCHEMA};
       create table ${RUN_TABLE} (
         id uuid primary key, started_at timestamptz not null default pg_catalog.now(),
         is_ended boolean not null default false
       );
       create table ${ACCOUNT_TABLE} (user_id uuid primary key);
       insert into ${RUN_TABLE} (id) values (${sqlLiteral(run.id)});
       insert into ${ACCOUNT_TABLE} values (${sqlLiteral(firstUser)});
     end $live$`,
  );

const recordedAccounts = async (sql: ProjectSql): Promise<string[]> => {
  const rows = await sql.query(
    'the recorded accounts',
    `select user_id::text as id from ${ACCOUNT_TABLE}`,
  );
  const parsed = z.array(z.object({ id: uuidSchema })).safeParse(rows);
  if (!parsed.success) throw new CheckError('expected: the recorded accounts');
  return parsed.data.map((row) => row.id);
};

/** The functions the check injected, the triggers that call them with them; the run is over. */
const REMOVE_TRIGGERS = `do $live$
  declare injected regprocedure;
  begin
    update ${RUN_TABLE} set is_ended = true;
    for injected in select p.oid from pg_catalog.pg_proc p
      where p.pronamespace = pg_catalog.to_regnamespace(${sqlLiteral(PROBE_SCHEMA)})
    loop
      execute 'drop function ' || injected::text || ' cascade';
    end loop;
  end $live$`;

const REMAINING_TRIGGERS = `pg_catalog.pg_trigger t
  join pg_catalog.pg_proc p on p.oid = t.tgfoid
  where p.pronamespace = pg_catalog.to_regnamespace(${sqlLiteral(PROBE_SCHEMA)})`;

/** What to add to a failed cleaning up about the accounts no later run will know of. */
const leftForGood = (accounts: number, atMost = ''): string =>
  accounts === 0
    ? ''
    : `; accounts left that no record holds, so no later run removes them: ${atMost}${String(accounts)}`;

/**
 * Removes a run: its triggers first and on their own, so a deletion that fails leaves none; then its
 * accounts, whose rows go with them; the record last, so whatever stays is known to the next run.
 * Each step is looked at afterwards. It throws what went wrong.
 */
export const removeRun = async (sql: ProjectSql, run: LiveRun, now: Clock): Promise<void> => {
  const deadline = now() + CLEANUP_LIMIT_MS;
  const step = async <T>(work: () => Promise<T>): Promise<T> => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await work();
      } catch (error) {
        if (attempt === STEP_ATTEMPTS || now() > deadline) throw error;
      }
    }
  };
  const failures: string[] = [];
  const tried = async (work: () => Promise<void>): Promise<void> => {
    try {
      await step(work);
    } catch (error) {
      failures.push(printableReason(error));
    }
  };

  let recorded: readonly string[] = [];
  let isRecorded: boolean;
  try {
    isRecorded = await step(async () => (await readRecord(sql))?.id === run.id);
    if (isRecorded) recorded = await step(() => recordedAccounts(sql));
  } catch (error) {
    throw new CheckError(printableReason(error) + leftForGood(run.made.length, 'up to '));
  }
  if (isRecorded) {
    await tried(async () => {
      await sql.run('remove the triggers', REMOVE_TRIGGERS);
      expect((await count(sql, 'the triggers left', REMAINING_TRIGGERS)) === 0, 'no trigger left');
    });
  }
  const ids = [...new Set([...recorded, ...run.made])];
  if (ids.length > 0) {
    // An account the SQL does not see was made in another project: only its own SQL can remove it.
    await tried(async () => {
      const unseen = run.made.length - (await countAccounts(sql, run.made));
      expect(unseen === 0, `the SQL to see each account made; ${String(unseen)} stay in the API's`);
    });
    await tried(async () => {
      await sql.run(
        'delete the accounts',
        `delete from auth.users where is_anonymous and id in ${listOf(ids)}`,
      );
      expect((await countAccounts(sql, ids)) === 0, 'no account left');
    });
  }
  if (isRecorded && failures.length === 0) {
    await tried(() => sql.run('remove the record', `drop schema ${PROBE_SCHEMA} cascade`));
  }
  if (failures.length === 0) return;
  const unrecorded = run.made.filter((id) => !recorded.includes(id));
  const left = await countAccounts(sql, unrecorded).then(
    (n) => leftForGood(n),
    () => leftForGood(unrecorded.length, 'up to '),
  );
  throw new CheckError(failures.join('; ') + left);
};

/** Removes what a run that was killed, or could not clean up, left behind. */
export const removeLeftRun = async (sql: ProjectSql, now: Clock): Promise<boolean> => {
  const record = await readRecord(sql);
  if (record?.isLeft !== true) return false;
  await removeRun(sql, { id: record.id, made: [] }, now);
  return true;
};
