import { CLIENT_TS_CORPUS } from '@tally/shared/corpora';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// The server's half of the clientTs twin (decisions/deliberate-twins.md, Allowed): the generated
// cmd_try_timestamptz accepts exactly the corpus's accepted strings. The phone's half:
// packages/shared/src/commands/client-ts-corpus.test.ts.

describe('cmd_try_timestamptz', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
  });
  afterAll(async () => db.close());

  it.each(CLIENT_TS_CORPUS.map(({ value, accepted }) => [JSON.stringify(value), value, accepted]))(
    '%s is accepted: %s',
    async (_label, value, accepted) => {
      const [row] = await db.admin(
        'select public.cmd_try_timestamptz($1) is not null as accepted',
        [value],
      );
      expect(row?.accepted).toBe(accepted);
    },
  );

  it('keeps the instant it accepts', async () => {
    const [row] = await db.admin(
      `select public.cmd_try_timestamptz($1) = '2026-01-05T10:00:00.123Z'::timestamptz as same`,
      ['2026-01-05T10:00:00.123Z'],
    );
    expect(row?.same).toBe(true);
  });
});
