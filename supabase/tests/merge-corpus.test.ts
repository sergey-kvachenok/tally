import { MERGE_CORPUS } from '@tally/shared/corpora';
import { TABLE_NAME } from '@tally/shared/model';
import { makeExercise, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { SchemaDb, tableOf } from './harness';
import { storedRows } from './stored-rows';

// The server's half of the last-write-wins twin (decisions/deliberate-twins.md, Allowed):
// apply_row_changes gives every row of the corpus. The phone's half:
// packages/shared/src/commands/apply/merge-row-change-corpus.test.ts.

const APPLY = 'select public.apply_row_changes($1, $2::timestamptz, $3::jsonb)';

describe('apply_row_changes on the corpus', () => {
  let db: SchemaDb | undefined;
  /** The corpus's account without a row; its rows go with it. */
  beforeEach(async () => {
    db ??= await SchemaDb.create();
    await db.admin('delete from auth.users');
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
  });
  afterAll(async () => db?.close());

  it.each(MERGE_CORPUS.map((entry) => [entry.name, entry]))('%s', async (_name, entry) => {
    if (db === undefined) throw new Error('no database');
    // A set belongs to an exercise, which is there.
    if (entry.table === TABLE_NAME.ExerciseSets) {
      await db.insert(tableOf(TABLE_NAME.Exercises), {
        ...makeExercise(),
        clientTs: TEST_NOW,
        updatedAt: TEST_NOW,
      });
    }
    if (entry.start !== null) {
      await db.insert(tableOf(entry.table), { ...entry.start, updatedAt: TEST_NOW });
    }
    for (const command of entry.commands) {
      await db.admin(APPLY, [TEST_ID.User, command.clientTs, JSON.stringify(command.changes)]);
    }
    const rows = await storedRows(db, entry.table);
    if (entry.expected === null) expect(rows).toEqual([]);
    else expect(rows).toEqual([expect.objectContaining(entry.expected)]);
  });
});
