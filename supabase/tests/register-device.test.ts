import { TEST_ID, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLIENT_ROLE, SchemaDb, sqlStateOf } from './harness';

// Registration and the open phone (decisions/account.md), and standing proof 1 for them: only
// register_device reaches the two tables, it writes the caller's rows only, and a repeat or a
// second phone never takes the account over.

const REGISTER = 'select public.register_device($1) as answer';
const PHONE = testUuid(201);
const SECOND_PHONE = testUuid(202);
const owner = { role: CLIENT_ROLE.Authenticated, userId: TEST_ID.User };
const stranger = { role: CLIENT_ROLE.Authenticated, userId: TEST_ID.OtherUser };
const signedOut = { role: CLIENT_ROLE.Anon, userId: null };
const noUser = { role: CLIENT_ROLE.Authenticated, userId: null };
const INSUFFICIENT_PRIVILEGE = '42501';
const NULL_VALUE_NOT_ALLOWED = '22004';

describe('register_device', () => {
  let db: SchemaDb;
  const register = async (caller: typeof owner, deviceId: string) =>
    (await db.commitAs(caller, REGISTER, [deviceId]))[0]?.answer;
  /** Every registration row, with xmin: a write gives a row a new one. */
  const rows = async () => ({
    devices: await db.admin(
      'select id, user_id, xmin::text as version from public.devices order by user_id, id',
    ),
    phones: await db.admin(
      'select user_id, device_id, xmin::text as version from public.account_phones order by 1',
    ),
  });
  const failureOf = (promise: Promise<unknown>) =>
    promise.then(
      () => 'done',
      (error: unknown) => sqlStateOf(error),
    );

  beforeAll(async () => {
    db = await SchemaDb.create();
    for (const userId of [TEST_ID.User, TEST_ID.OtherUser]) {
      await db.admin('insert into auth.users (id) values ($1)', [userId]);
    }
  });
  afterAll(async () => db.close());

  it('refuses a signed-out caller, a caller with no subject and no device id', async () => {
    expect(await failureOf(db.commitAs(signedOut, REGISTER, [PHONE]))).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await failureOf(db.commitAs(noUser, REGISTER, [PHONE]))).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await failureOf(db.commitAs(owner, REGISTER, [null]))).toBe(NULL_VALUE_NOT_ALLOWED);
    expect(await rows()).toEqual({ devices: [], phones: [] });
  });

  it('records the first phone of an account as its open phone', async () => {
    expect(await register(owner, PHONE)).toEqual({ open: true });
    const { devices, phones } = await rows();
    expect(devices.map(({ id, user_id }) => ({ id, user_id }))).toEqual([
      { id: PHONE, user_id: TEST_ID.User },
    ]);
    expect(phones.map(({ user_id, device_id }) => ({ user_id, device_id }))).toEqual([
      { user_id: TEST_ID.User, device_id: PHONE },
    ]);
  });

  it('writes nothing on a repeat and answers the same', async () => {
    const before = await rows();
    expect(await register(owner, PHONE)).toEqual({ open: true });
    expect(await rows()).toEqual(before);
  });

  it('keeps the open phone when a second phone of the account registers', async () => {
    expect(await register(owner, SECOND_PHONE)).toEqual({ open: false });
    const { devices, phones } = await rows();
    expect(devices.map(({ id }) => id)).toEqual([PHONE, SECOND_PHONE]);
    expect(phones.map(({ device_id }) => device_id)).toEqual([PHONE]);
  });

  it("gives another account the same phone id as a row of its own, leaving the owner's", async () => {
    const before = await rows();
    expect(await register(stranger, PHONE)).toEqual({ open: true });
    const after = await rows();
    expect(after.devices.filter((row) => row.user_id === TEST_ID.OtherUser)).toHaveLength(1);
    expect(after.phones.filter((row) => row.user_id === TEST_ID.User)).toEqual(
      before.phones.filter((row) => row.user_id === TEST_ID.User),
    );
  });

  it('records a registering phone when the account is open on none', async () => {
    await db.admin('update public.account_phones set device_id = null where user_id = $1', [
      TEST_ID.User,
    ]);
    expect(await register(owner, SECOND_PHONE)).toEqual({ open: true });
    expect(await register(owner, PHONE)).toEqual({ open: false });
  });

  it('lets no client role read or write the registration tables', async () => {
    for (const caller of [owner, signedOut]) {
      for (const sql of [
        'select * from public.devices',
        'select * from public.account_phones',
        'insert into public.devices (id, user_id) values ($1, $2)',
        'update public.account_phones set device_id = null',
      ]) {
        const params = sql.includes('$2') ? [PHONE, TEST_ID.User] : [];
        expect(await failureOf(db.asClient(caller, sql, params)), sql).toBe(INSUFFICIENT_PRIVILEGE);
      }
    }
  });

  it("goes with the account: deleting it removes the account's rows only", async () => {
    await db.admin('delete from auth.users where id = $1', [TEST_ID.User]);
    const { devices, phones } = await rows();
    expect(devices.map(({ user_id }) => user_id)).toEqual([TEST_ID.OtherUser]);
    expect(phones.map(({ user_id }) => user_id)).toEqual([TEST_ID.OtherUser]);
  });
});
