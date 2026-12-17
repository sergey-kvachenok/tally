import { MERGE_CORPUS } from '@tally/shared/corpora';
import { camelOf, TABLE_NAME } from '@tally/shared/model';
import { TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { type Row, SchemaDb } from './harness';

// The server's half of the last-write-wins twin (decisions/deliberate-twins.md, Allowed):
// apply_row_changes gives every row of the corpus. The phone's half:
// packages/shared/src/commands/apply/merge-row-change-corpus.test.ts.

const TABLE = `public.${TABLE_NAME.UserSettings}`;
const APPLY = 'select public.apply_row_changes($1, $2::timestamptz, $3::jsonb)';

/** A stored row in the corpus's camelCase form, timestamps in the text form of the phone. */
const camelRow = (row: Row): Row =>
  Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      camelOf(column),
      value instanceof Date ? value.toISOString() : value,
    ]),
  );

describe('apply_row_changes on the corpus', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
  });
  beforeEach(async () => db.admin(`delete from ${TABLE}`));
  afterAll(async () => db.close());

  it.each(MERGE_CORPUS.map((entry) => [entry.name, entry]))('%s', async (_name, entry) => {
    if (entry.start !== null) await db.insert(TABLE, { ...entry.start, updatedAt: TEST_NOW });
    for (const command of entry.commands) {
      await db.admin(APPLY, [TEST_ID.User, command.clientTs, JSON.stringify(command.changes)]);
    }
    const rows = (await db.admin(`select * from ${TABLE}`)).map(camelRow);
    if (entry.expected === null) expect(rows).toEqual([]);
    else expect(rows).toEqual([expect.objectContaining(entry.expected)]);
  });
});
