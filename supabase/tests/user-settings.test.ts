import { TABLE_NAME, userSettingsSchema } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// The settings table's own behaviour: its row-local domains refuse in Postgres exactly what the
// row schema refuses (independent examples, run in both runtimes), and the server stamps its
// clocks.

const TABLE = `public.${TABLE_NAME.UserSettings}`;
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
  ] as const)(
    '%s = %s: accepted %s by the row schema and by Postgres',
    async (field, value, ok) => {
      expect(userSettingsSchema.shape[field].safeParse(value).success).toBe(ok);
      expect(await db.accepts(TABLE, storedRow({ [field]: value }))).toBe(ok);
    },
  );

  it('stamps created_at and updated_at with the server clock, whatever the row says', async () => {
    await db.insert(TABLE, storedRow({ updatedAt: PAST }));
    const [row] = await db.admin(
      `select created_at > $1::timestamptz as created, updated_at > $1::timestamptz as updated
       from ${TABLE}`,
      [PAST],
    );
    expect(row).toEqual({ created: true, updated: true });
  });
});
