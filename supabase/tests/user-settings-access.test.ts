import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLIENT_ROLE, SchemaDb, sqlStateOf } from './harness';

// Standing proof 1 for the settings table (docs/acceptance.md): the owner reads its row, a
// stranger and a signed-out caller read nothing, and no client writes. The effective privileges
// of every object: client-privileges.test.ts.

const TABLE = `public.${TABLE_NAME.UserSettings}`;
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
});
