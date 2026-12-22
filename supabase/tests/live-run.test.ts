import { testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  beginRecord,
  type LiveRun,
  PROBE_SCHEMA,
  proveSameProject,
  recordAccount,
  refuseBesideAnother,
  removeLeftRun,
  removeRun,
} from '../live/live-run';
import type { ProjectSql } from '../live/project-sql';
import { failingTrigger } from './fail-on-marker';
import { SchemaDb } from './harness';

// What the live check may remove from a project: what its own record names, nothing else, and its
// triggers even when an account cannot be deleted.

const [RUN, OTHER_RUN, FIRST, SECOND, STRANGER] = [1, 2, 11, 12, 13].map(testUuid) as [
  string,
  string,
  string,
  string,
  string,
];
const NOW = () => 0;

describe('the record of a live run', () => {
  let db: SchemaDb;
  let sql: ProjectSql;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await db.admin(`alter table auth.users add is_anonymous boolean not null default true,
      add raw_user_meta_data jsonb not null default '{"tally_live_check": true}'`);
    sql = {
      run: async (_label, text) => {
        await db.admin(text);
      },
      query: (_label, text) => db.admin(text),
    };
  });
  afterEach(async () => db.close());

  const addUsers = async (...ids: string[]) => {
    for (const id of ids) await db.admin('insert into auth.users (id) values ($1)', [id]);
  };
  const users = async () =>
    (await db.admin('select id from auth.users order by id')).map((row) => row.id);
  const triggers = () =>
    db.admin(`select tgname from pg_trigger where tgname = 'zz_fail_on_marker'`);
  const hasRecord = async () =>
    (await db.admin(`select from pg_namespace where nspname = '${PROBE_SCHEMA}'`)).length > 0;

  /** A run with two recorded accounts and its trigger, beside an account of somebody else. */
  const startRun = async (): Promise<LiveRun> => {
    const run = { id: RUN, made: [FIRST, SECOND] };
    await addUsers(FIRST, SECOND, STRANGER);
    await beginRecord(sql, run, FIRST);
    await recordAccount(sql, SECOND);
    const injected = failingTrigger({ schema: PROBE_SCHEMA, when: 'true', code: "'55P03'" });
    for (const statement of injected) await db.admin(statement);
    return run;
  };
  const makeOld = () =>
    db.admin(`update ${PROBE_SCHEMA}.run set started_at = now() - interval '1 hour'`);

  it('removes the accounts, the triggers and the record of the run, and no other account', async () => {
    await removeRun(sql, await startRun(), NOW);
    expect(await users()).toEqual([STRANGER]);
    expect(await triggers()).toEqual([]);
    expect(await hasRecord()).toBe(false);
  });

  it('refuses beside a run that may be at work, and leaves it alone', async () => {
    await startRun();
    await expect(refuseBesideAnother(sql)).rejects.toThrow(/^refused: another run/);
    expect(await removeLeftRun(sql, NOW)).toBe(false);
    const late = { id: OTHER_RUN, made: [STRANGER] };
    await expect(beginRecord(sql, late, STRANGER)).rejects.toThrow();
    await removeRun(sql, late, NOW);
    expect(await users()).toEqual([FIRST, SECOND]);
    expect(await triggers()).toHaveLength(1);
  });

  it('is cleaned up by the next run once nobody can be at it', async () => {
    await startRun();
    await makeOld();
    await refuseBesideAnother(sql);
    expect(await removeLeftRun(sql, NOW)).toBe(true);
    expect(await users()).toEqual([STRANGER]);
    expect(await hasRecord()).toBe(false);
  });

  it('loses its triggers when a deletion fails, says so, and leaves the rest to the next run', async () => {
    const run = await startRun();
    await db.admin(`create function public.zz_keep() returns trigger language plpgsql as
      $$ begin raise exception 'kept'; end $$`);
    await db.admin(`create trigger zz_keep before delete on auth.users
      for each row execute function public.zz_keep()`);
    await expect(removeRun(sql, run, NOW)).rejects.toThrow();
    expect(await triggers()).toEqual([]);
    expect(await users()).toEqual([FIRST, SECOND, STRANGER]);
    await db.admin('drop function public.zz_keep() cascade');
    expect(await removeLeftRun(sql, NOW)).toBe(true);
    expect(await users()).toEqual([STRANGER]);
  });

  it('says how many accounts stay that no record holds, without naming them', async () => {
    const run = { id: RUN, made: [FIRST, SECOND] };
    await addUsers(FIRST, SECOND);
    await beginRecord(sql, run, FIRST);
    const undeletable: ProjectSql = {
      ...sql,
      run: (label, text) =>
        label === 'delete the accounts' ? Promise.reject(new Error('x')) : sql.run(label, text),
    };
    await expect(removeRun(undeletable, run, NOW)).rejects.toThrow(/no later run removes them: 1$/);
    const unreadable: ProjectSql = { ...sql, query: () => Promise.reject(new Error('x')) };
    await expect(removeRun(unreadable, run, NOW)).rejects.toThrow(
      /no later run removes them: up to 2$/,
    );
    await recordAccount(sql, SECOND);
    await expect(removeRun(undeletable, run, NOW)).rejects.toThrow(/^an unexpected Error$/);
    expect(await users()).toEqual([FIRST, SECOND]);
  });

  it('is not started for an account the SQL does not see, whose removal is not claimed', async () => {
    await expect(proveSameProject(sql, FIRST)).rejects.toThrow(/reach one project/);
    await expect(removeRun(sql, { id: RUN, made: [FIRST] }, NOW)).rejects.toThrow(
      /stay in the API/,
    );
  });
});
