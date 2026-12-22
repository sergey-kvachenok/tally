import { TEST_ID } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import { postgrestStandIn } from './postgrest-stand-in';

// The Data API stand-in runs only the request PostgREST would route to the function: a POST to its
// exact path. A client that calls anything else must not look as if it worked.

const PATH = 'http://localhost:54321/rest/v1/rpc/apply_commands';

describe('the Data API stand-in', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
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
});
