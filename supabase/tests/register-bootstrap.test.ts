import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CLIENT_ROLE, type Row, SchemaDb, SQLSTATE, sqlStateOf } from './harness';
import {
  logOf,
  phoneSettingsRow,
  REGISTER_SQL,
  ROUNDING_CLIENT_TS,
  SETTINGS_TABLE,
  settingsRow,
} from './write-path';

// The first settings row of a new account, created by the phone's registration
// (decisions/data-model.md, "One write path"): only for the open phone of an account that has
// none, checked before any conversion, never touching an existing row; a refused first row fails
// the whole registration. The races of two registrations at once: supabase/races.

const PHONE = testUuid(271);
const SECOND_PHONE = testUuid(272);
const caller = (userId: string) => ({ role: CLIENT_ROLE.Authenticated, userId });

describe('the settings row a registration creates', () => {
  let db: SchemaDb;
  const register = async (userId: string, deviceId: string, settings: unknown) =>
    (await db.commitAs(caller(userId), REGISTER_SQL, [deviceId, JSON.stringify(settings)]))[0]
      ?.answer;
  const refusal = async (userId: string, deviceId: string, settings: unknown) =>
    register(userId, deviceId, settings).then(
      () => 'registered',
      (error: unknown) => sqlStateOf(error),
    );
  /** Every row the registration of `userId` could write, with row versions. */
  const footprint = async (userId: string): Promise<Record<string, Row[]>> => ({
    devices: await db.admin('select *, xmin::text as v from public.devices where user_id = $1', [
      userId,
    ]),
    phones: await db.admin(
      'select *, xmin::text as v from public.account_phones where user_id = $1',
      [userId],
    ),
    settings: await db.admin(
      `select *, xmin::text as v from ${SETTINGS_TABLE} where user_id = $1`,
      [userId],
    ),
  });

  beforeEach(async () => {
    db = await SchemaDb.create();
    for (const userId of [TEST_ID.User, TEST_ID.OtherUser]) {
      await db.admin('insert into auth.users (id) values ($1)', [userId]);
    }
  });
  afterEach(async () => db.close());

  it("is the open phone's own row for a new account, bound to the caller", async () => {
    const row = phoneSettingsRow(TEST_ID.User, {
      locale: 'pl',
      theme: 'clay',
      clientTs: testIsoAt(-60),
    });
    expect(await register(TEST_ID.User, PHONE, row)).toEqual({ open: true });
    const stored = await settingsRow(db, TEST_ID.User);
    expect(stored).toMatchObject({ user_id: TEST_ID.User, locale: 'pl', theme: 'clay' });
    expect((stored?.client_ts as Date).toISOString()).toBe(testIsoAt(-60));
  });

  it('is taken without its owner and with the server clocks it sent ignored', async () => {
    const row = Object.fromEntries(
      Object.entries({
        ...phoneSettingsRow(TEST_ID.User),
        updatedAt: testIsoAt(-999),
        createdAt: testIsoAt(-999),
      }).filter(([field]) => field !== 'userId'),
    );
    expect(await register(TEST_ID.User, PHONE, row)).toEqual({ open: true });
    const stored = await settingsRow(db, TEST_ID.User);
    expect((stored?.created_at as Date).toISOString()).not.toBe(testIsoAt(-999));
  });

  it('leaves an existing row and the registration untouched on a repeat, whatever it sends', async () => {
    await register(TEST_ID.User, PHONE, phoneSettingsRow(TEST_ID.User));
    const before = await footprint(TEST_ID.User);
    for (const settings of [
      phoneSettingsRow(TEST_ID.User, { locale: 'de' }),
      { nonsense: true },
      null,
    ]) {
      expect(await register(TEST_ID.User, PHONE, settings)).toEqual({ open: true });
    }
    expect(await footprint(TEST_ID.User)).toEqual(before);
  });

  it('is not created by a phone that is not the open one', async () => {
    await db.admin('insert into public.devices (id, user_id) values ($1, $2)', [
      PHONE,
      TEST_ID.User,
    ]);
    await db.admin('insert into public.account_phones (user_id, device_id) values ($1, $2)', [
      TEST_ID.User,
      PHONE,
    ]);
    expect(await register(TEST_ID.User, SECOND_PHONE, phoneSettingsRow(TEST_ID.User))).toEqual({
      open: false,
    });
    expect(await settingsRow(db, TEST_ID.User)).toBeUndefined();
  });

  it.each([
    ["another account's owner", { userId: TEST_ID.OtherUser }],
    ['a value outside the domain', { locale: 'de' }],
    ['a string for an integer', { defaultRestSec: '90' }],
    ['a fraction for an integer', { defaultRestSec: 5.5 }],
    ['a word for a boolean', { restTimerEnabled: 'yes' }],
    ['a rounding clientTs', { clientTs: ROUNDING_CLIENT_TS }],
    ['a key the row has not', { vibration: true }],
    ['a missing field', { theme: undefined }],
    ['a missing client clock', { clientTs: undefined }],
  ])('refused for %s fails the whole first registration', async (_case, changes) => {
    await register(TEST_ID.OtherUser, testUuid(279), phoneSettingsRow(TEST_ID.OtherUser));
    const victimBefore = await footprint(TEST_ID.OtherUser);
    expect(await refusal(TEST_ID.User, PHONE, phoneSettingsRow(TEST_ID.User, changes))).toBe(
      SQLSTATE.InvalidParameterValue,
    );
    expect(await footprint(TEST_ID.User)).toEqual({ devices: [], phones: [], settings: [] });
    expect(await footprint(TEST_ID.OtherUser)).toEqual(victimBefore);
    expect(await logOf(db, TEST_ID.OtherUser)).toEqual([]);
  });

  it('refused as JSON null or SQL NULL on a first registration fails it too', async () => {
    expect(await refusal(TEST_ID.User, PHONE, null)).toBe(SQLSTATE.InvalidParameterValue);
    const sqlNull = await db.commitAs(caller(TEST_ID.User), REGISTER_SQL, [PHONE, null]).then(
      () => 'registered',
      (error: unknown) => sqlStateOf(error),
    );
    expect(sqlNull).toBe(SQLSTATE.NullValueNotAllowed);
    expect(await footprint(TEST_ID.User)).toEqual({ devices: [], phones: [], settings: [] });
  });

  it('is not read at all, SQL NULL included, on a repeat or by a phone that is not the open one', async () => {
    await register(TEST_ID.User, PHONE, phoneSettingsRow(TEST_ID.User));
    const before = await footprint(TEST_ID.User);
    const withSqlNull = async (deviceId: string) =>
      (await db.commitAs(caller(TEST_ID.User), REGISTER_SQL, [deviceId, null]))[0]?.answer;
    expect(await withSqlNull(PHONE)).toEqual({ open: true });
    expect(await withSqlNull(SECOND_PHONE)).toEqual({ open: false });
    const after = await footprint(TEST_ID.User);
    expect(after.settings).toEqual(before.settings);
    expect(after.phones).toEqual(before.phones);
  });
});
