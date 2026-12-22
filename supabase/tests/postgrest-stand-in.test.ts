import { JUMP_ROPE, makeCatalog, SQUAT, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { catalogLoadSql } from '../seed/catalog-load';
import { SchemaDb } from './harness';
import { postgrestStandIn } from './postgrest-stand-in';
import { phoneSettingsRow, SETTINGS_TABLE } from './write-path';

// The Data API stand-in runs only the request PostgREST would route to the function: a POST to its
// exact path. A client that calls anything else must not look as if it worked.

const PATH = 'http://localhost:54321/rest/v1/rpc/apply_commands';

describe('the Data API stand-in', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
    await db.insert(SETTINGS_TABLE, { ...phoneSettingsRow(TEST_ID.User), updatedAt: TEST_NOW });
    await db.adminScript(catalogLoadSql(makeCatalog(1, SQUAT)));
    await db.adminScript(catalogLoadSql(makeCatalog(2, SQUAT, JUMP_ROPE)));
  });
  afterAll(async () => db.close());

  it.each([
    ['a POST to the exact path', 'POST', PATH, 200, 1],
    ['a GET', 'GET', PATH, 405, 0],
    ['a PATCH', 'PATCH', PATH, 405, 0],
    ['a path under another one', 'POST', PATH.replace('/rest/', '/proxy/rest/'), 404, 0],
    ['a path that goes on', 'POST', `${PATH}/more`, 404, 0],
    ['another path', 'POST', PATH.replace('/rpc/', '/'), 404, 0],
  ])('answers %s', async (_, method, url, status, calls) => {
    const server = postgrestStandIn(db);
    const answer = await server.fetch(url, {
      method,
      headers: { Authorization: `Bearer ${TEST_ID.User}` },
      body: JSON.stringify({ commands: [] }),
    });
    expect([answer.status, server.calls.length]).toEqual([status, calls]);
  });

  const ROWS = PATH.replace('/rpc/apply_commands', '/user_settings');
  const ONE = `?select=*&user_id=in.(${TEST_ID.User})`;
  it.each([
    ['the caller’s own row, counted', ONE, TEST_ID.User, 'count=exact', 200, '0-0/1'],
    ['no row of another user', ONE, TEST_ID.OtherUser, 'count=exact', 200, '*/0'],
    ['a read without a count', ONE, TEST_ID.User, '', 404, null],
    ['a read without a filter', '?select=*', TEST_ID.User, 'count=exact', 404, null],
  ])('a GET of a table: %s', async (_, query, caller, prefer, status, range) => {
    const answer = await postgrestStandIn(db).fetch(`${ROWS}${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${caller}`, Prefer: prefer },
    });
    expect([answer.status, answer.headers.get('content-range')]).toEqual([status, range]);
  });

  it('a GET of the catalog above a version: its rows, each with the rows that refer to it', async () => {
    const answer = await postgrestStandIn(db).fetch(
      `${PATH.replace('/rpc/apply_commands', '/catalog_exercises')}?select=*,catalog_exercise_names(*),catalog_exercise_synonyms(*)&catalog_version=gt.1`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${TEST_ID.User}`, Prefer: 'count=exact' },
      },
    );
    expect([answer.status, answer.headers.get('content-range')]).toEqual([200, '0-0/1']);
    expect(await answer.json()).toEqual([
      expect.objectContaining({
        slug: 'jump-rope',
        records_time: true,
        catalog_version: 2,
        catalog_exercise_names: expect.arrayContaining([
          { exercise_slug: 'jump-rope', locale: 'en', name: 'Jump rope' },
        ]) as unknown,
        catalog_exercise_synonyms: [],
      }),
    ]);
  });
});
