import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLIENT_ROLE, CLIENT_ROLES, SchemaDb, sqlStateOf } from './harness';

// Standing proof 1 for the settings table (docs/acceptance.md): the owner reads its row, a
// stranger and a signed-out caller read nothing, no client writes, and the objects a later
// migration creates stay closed to clients (decisions/data-model.md, "Access and integrity").

const TABLE = `public.${TABLE_NAME.UserSettings}`;
const PRIVILEGES = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
const INSUFFICIENT_PRIVILEGE = '42501';

const owner = { role: CLIENT_ROLE.Authenticated, userId: TEST_ID.User };
const stranger = { role: CLIENT_ROLE.Authenticated, userId: TEST_ID.OtherUser };
const signedOut = { role: CLIENT_ROLE.Anon, userId: null };
const noUser = { role: CLIENT_ROLE.Authenticated, userId: null };

const WRITES: readonly (readonly [string, string, unknown[]])[] = [
  ['insert', `insert into ${TABLE} (user_id) values ($1)`, [TEST_ID.User]],
  ['update', `update ${TABLE} set default_rest_sec = 60 where user_id = $1`, [TEST_ID.User]],
  ['delete', `delete from ${TABLE} where user_id = $1`, [TEST_ID.User]],
  ['truncate', `truncate ${TABLE}`, []],
];

describe('access to the settings table', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    for (const userId of [TEST_ID.User, TEST_ID.OtherUser]) {
      await db.admin('insert into auth.users (id) values ($1)', [userId]);
      await db.insert(TABLE, {
        ...makeSettings({ userId }),
        clientTs: TEST_NOW,
        updatedAt: TEST_NOW,
      });
    }
  });
  afterAll(async () => db.close());

  it('the owner reads its own row and no other', async () => {
    expect(await db.asClient(owner, `select user_id from ${TABLE}`)).toEqual([
      { user_id: TEST_ID.User },
    ]);
  });

  it("a stranger reads nothing of the owner's", async () => {
    const sql = `select user_id from ${TABLE} where user_id = $1`;
    expect(await db.asClient(stranger, sql, [TEST_ID.User])).toEqual([]);
  });

  it('a signed-out caller reads nothing', async () => {
    await expect(db.asClient(signedOut, `select * from ${TABLE}`)).rejects.toMatchObject({
      code: INSUFFICIENT_PRIVILEGE,
    });
    expect(await db.asClient(noUser, `select * from ${TABLE}`)).toEqual([]);
  });

  it.each(
    [owner, signedOut].flatMap((caller) =>
      WRITES.map(([name, sql, params]) => [caller.role, name, caller, sql, params] as const),
    ),
  )('%s cannot %s', async (_role, _write, caller, sql, params) => {
    const failure = await db.asClient(caller, sql, params).then(
      () => 'written',
      (error: unknown) => sqlStateOf(error),
    );
    expect(failure).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it('gives the client roles only the read of the table', async () => {
    const granted = await db.admin(
      `select r as role, p as privilege
       from unnest($1::text[]) r cross join unnest($2::text[]) p
       where pg_catalog.has_table_privilege(r, $3, p) order by 1, 2`,
      [CLIENT_ROLES, PRIVILEGES, TABLE],
    );
    expect(granted).toEqual([{ role: 'authenticated', privilege: 'SELECT' }]);
  });

  it('lets no client role execute a function of the schema', async () => {
    const executable = await db.admin(
      `select r as role, f.oid::regprocedure::text as function
       from pg_catalog.pg_proc f cross join unnest($1::text[]) r
       where f.pronamespace = 'public'::regnamespace
         and pg_catalog.has_function_privilege(r, f.oid, 'EXECUTE')`,
      [CLIENT_ROLES],
    );
    expect(executable).toEqual([]);
  });

  it('keeps a table and a function created later closed to clients', async () => {
    await db.admin('create table public.zz_probe (id int)');
    await db.admin(
      'create function public.zz_probe_fn() returns int language sql as $$ select 1 $$',
    );
    const opened = await db.admin(
      `select r as role from unnest($1::text[]) r
       where pg_catalog.has_table_privilege(r, 'public.zz_probe', 'SELECT, INSERT, UPDATE, DELETE')
         or pg_catalog.has_function_privilege(r, 'public.zz_probe_fn()', 'EXECUTE')`,
      [CLIENT_ROLES],
    );
    await db.admin('drop function public.zz_probe_fn()');
    await db.admin('drop table public.zz_probe');
    expect(opened).toEqual([]);
  });
});
