import { rowClockShape, userSettingsSchema } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb, SETTINGS_TABLE } from './harness';

// The settings table's own behaviour: its row-local domains refuse in Postgres exactly what the
// row schema refuses (independent examples, run in both runtimes), and the server stamps its
// clocks.

const PAST = '2020-01-01T00:00:00.000Z';
const storedRow = (overrides: Record<string, unknown>) => ({
  ...makeSettings(),
  clientTs: TEST_NOW,
  updatedAt: TEST_NOW,
  ...overrides,
});

describe('the settings table', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
  });
  afterAll(async () => db.close());

  it.each([
    ['defaultRestSec', 0, true],
    ['defaultRestSec', 4, false],
    ['defaultRestSec', 5, true],
    ['defaultRestSec', -1, false],
    ['defaultRestSec', 2_147_483_647, true],
    ['defaultRestSec', 2_147_483_648, false],
    ['locale', 'pl', true],
    ['locale', 'de', false],
    ['timerSignal', 'sound', true],
    ['timerSignal', 'beep', false],
    ['theme', 'night', true],
    ['theme', 'neon', false],
    ['themeMode', 'dark', true],
    ['themeMode', 'auto', false],
    ['weightUnit', 'lb', true],
    ['weightUnit', 'st', false],
    ['distanceUnit', 'mi', true],
    ['distanceUnit', 'm', false],
  ] as const)(
    '%s = %s: accepted %s by the row schema and by Postgres',
    async (field, value, ok) => {
      expect(userSettingsSchema.shape[field].safeParse(value).success).toBe(ok);
      expect(await db.accepts(SETTINGS_TABLE, storedRow({ [field]: value }))).toBe(ok);
    },
  );

  // A column stores an instant at millisecond precision and refuses what is not an instant. The
  // text form (UTC `Z`, three digits) is the row schema's: the cast runs before the check, so a
  // string with an offset, fewer digits or a rounding tail (.1230001) names a storable instant.
  it.each([
    ['2026-01-01T00:00:00.000Z', true, true],
    ['2026-01-01T00:00:00.000z', false, true],
    ['2026-01-01T00:00:00Z', false, true],
    ['2026-01-01T00:00:00.1Z', false, true],
    ['2026-01-01T00:00:00.12Z', false, true],
    ['2026-01-01T00:00:00.000+01:00', false, true],
    ['2026-01-01T00:00:00.1234Z', false, false],
    ['2026-01-01T00:00:00.1234567Z', false, false],
    ['2026-01-01T00:00:00+16:00', false, false],
    ['2026-01-01T00:00:00.1230001Z', false, true],
    ['infinity', false, false],
    ['-infinity', false, false],
  ] as const)('clientTs %s: row schema %s, Postgres %s', async (value, schemaOk, postgresOk) => {
    expect(rowClockShape.clientTs.safeParse(value).success).toBe(schemaOk);
    expect(await db.accepts(SETTINGS_TABLE, storedRow({ clientTs: value }))).toBe(postgresOk);
  });

  it('stores each kind of field in its native type', async () => {
    const types = await db.admin(
      `select a.attname as column, pg_catalog.format_type(a.atttypid, a.atttypmod) as type
       from pg_catalog.pg_attribute a
       where a.attrelid = $1::regclass and a.attname = any ($2::text[])
       order by a.attname`,
      [
        SETTINGS_TABLE,
        ['user_id', 'locale', 'default_rest_sec', 'rest_timer_enabled', 'client_ts'],
      ],
    );
    expect(types).toEqual([
      { column: 'client_ts', type: 'timestamp with time zone' },
      { column: 'default_rest_sec', type: 'integer' },
      { column: 'locale', type: 'text' },
      { column: 'rest_timer_enabled', type: 'boolean' },
      { column: 'user_id', type: 'uuid' },
    ]);
  });

  it('has one column default, the creation time', async () => {
    const defaults = await db.admin(
      `select a.attname as column, pg_catalog.pg_get_expr(d.adbin, d.adrelid) as expression
       from pg_catalog.pg_attrdef d
       join pg_catalog.pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
       where d.adrelid = $1::regclass`,
      [SETTINGS_TABLE],
    );
    expect(defaults).toEqual([{ column: 'created_at', expression: 'stored_instant(now())' }]);
  });

  it('stamps created_at and updated_at with the server clock, whatever the row says', async () => {
    await db.insert(SETTINGS_TABLE, storedRow({ updatedAt: PAST }));
    const [row] = await db.admin(
      `select created_at > $1::timestamptz as created, updated_at > $1::timestamptz as updated
       from ${SETTINGS_TABLE}`,
      [PAST],
    );
    expect(row).toEqual({ created: true, updated: true });
  });
});
