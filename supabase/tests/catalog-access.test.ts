import { CATALOG_TABLE, catalogRowsOf, catalogSeedSchema } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SERVER_SCHEMA } from '../schema/server-schema';
import { CLIENT_ROLE, SchemaDb, SQLSTATE, sqlStateOf } from './harness';

// Standing proof 1 for the catalog (docs/acceptance.md): reference data, read by every signed-in
// user and written by no client. The effective privileges of every object: security-checks.test.ts.

const seed = catalogSeedSchema.parse({
  catalogVersion: 1,
  exercises: [
    {
      slug: 'running',
      type: 'cardio',
      cardioFields: ['distance', 'time'],
      names: { ru: 'Бег', en: 'Running', pl: 'Bieganie' },
      synonyms: { ru: ['беговая дорожка'], en: [], pl: [] },
    },
  ],
});

const TABLES = Object.values(CATALOG_TABLE).map((table) => `${SERVER_SCHEMA}.${table}`);
const VERSIONS = `${SERVER_SCHEMA}.catalog_versions`;
const signedIn = [TEST_ID.User, TEST_ID.OtherUser].map((userId) => ({
  role: CLIENT_ROLE.Authenticated,
  userId,
}));
const signedOut = { role: CLIENT_ROLE.Anon, userId: null };

describe('access to the catalog', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin(`insert into ${VERSIONS} values (1)`);
    for (const [table, rows] of Object.entries(catalogRowsOf(seed))) {
      for (const row of rows) await db.insert(`${SERVER_SCHEMA}.${table}`, row);
    }
  });
  afterAll(async () => db.close());

  const failureOf = (caller: Parameters<SchemaDb['asClient']>[0], sql: string) =>
    db.asClient(caller, sql).then(
      () => 'done',
      (error: unknown) => sqlStateOf(error),
    );

  it('two accounts read the same exercise with its names and synonyms', async () => {
    for (const caller of signedIn) {
      const counts = await Promise.all(
        TABLES.map(async (table) => (await db.asClient(caller, `select * from ${table}`)).length),
      );
      expect(counts).toEqual([1, 3, 1]);
    }
  });

  it('a signed-out caller reads nothing, and no client reads the versions loaded', async () => {
    for (const table of TABLES) {
      expect(await failureOf(signedOut, `select * from ${table}`)).toBe(
        SQLSTATE.InsufficientPrivilege,
      );
    }
    for (const caller of [...signedIn, signedOut]) {
      expect(await failureOf(caller, `select * from ${VERSIONS}`)).toBe(
        SQLSTATE.InsufficientPrivilege,
      );
    }
  });

  it.each([...TABLES, VERSIONS])('no client writes %s', async (table) => {
    const [column] = Object.keys((await db.admin(`select * from ${table} limit 1`))[0] ?? {});
    const writes = [
      `insert into ${table} select * from ${table}`,
      `insert into ${table} default values`,
      `update ${table} set ${String(column)} = ${String(column)}`,
      `delete from ${table}`,
      `truncate ${table}`,
    ];
    for (const caller of [...signedIn, signedOut]) {
      for (const sql of writes) {
        expect(await failureOf(caller, sql), sql).toBe(SQLSTATE.InsufficientPrivilege);
      }
    }
  });
});
