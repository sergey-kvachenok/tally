import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

describe('the SQLite read model', () => {
  it('reads the settings row with its booleans and answers null for another user', () => {
    const db = openMigratedNodeDb();
    const settings = makeSettings({ restTimerEnabled: false });
    writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settings] }));
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getSettings(TEST_ID.User)).toMatchObject(settings);
    expect(model.getSettings(TEST_ID.OtherUser)).toBeNull();
  });
});
