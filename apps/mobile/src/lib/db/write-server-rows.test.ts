import { COMMAND_KIND, ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type UserSettings } from '@tally/shared/model';
import { makeCommand, makeSettings, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from './outbox';
import { readDeferredRows } from './pull-deferred';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';
import { writeServerRows } from './write-server-rows';

const upsert = (row: UserSettings): RowChange => ({
  table: TABLE_NAME.UserSettings,
  op: ROW_CHANGE_OP.Upsert,
  id: row.userId,
  row,
  clientTs: testIsoAt(20),
});

const withLocalSettings = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ user_settings: [makeSettings({ defaultRestSec: 90 })] }));
  return db;
};

const restOf = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select user_id, default_rest_sec from user_settings order by user_id');

const serverCopy = makeSettings({ defaultRestSec: 120 });

describe('writeServerRows', () => {
  it('writes a server row over the local one', () => {
    const db = withLocalSettings();
    expect(writeServerRows(db, [upsert(serverCopy)])).toEqual([]);
    expect(restOf(db)).toEqual([{ user_id: TEST_ID.User, default_rest_sec: 120 }]);
  });

  it('skips a refused row, reports it once and writes the rest', () => {
    const db = withLocalSettings();
    // display_unit is NOT NULL: SQLite refuses this row.
    const broken = upsert({ ...serverCopy, displayUnit: null } as unknown as UserSettings);
    const other = makeSettings({ userId: TEST_ID.OtherUser, defaultRestSec: 60 });
    const issues = writeServerRows(db, [broken, upsert(other)]);
    expect(issues.map((i) => i.id)).toEqual([TEST_ID.User]);
    expect(restOf(db)).toEqual(
      [
        { user_id: TEST_ID.User, default_rest_sec: 90 },
        { user_id: TEST_ID.OtherUser, default_rest_sec: 60 },
      ].sort((a, b) => a.user_id.localeCompare(b.user_id)),
    );
    expect(readDeferredRows(db).map((r) => r.id)).toEqual([TEST_ID.User]);
    expect(writeServerRows(db, [broken])).toEqual([]);
  });

  it('never overwrites a row a pending command wrote; it is deferred instead', () => {
    const db = withLocalSettings();
    const edit = makeCommand(COMMAND_KIND.UpdateSettings, { defaultRestSec: 90 });
    enqueueCommand(db, edit, [{ table: TABLE_NAME.UserSettings, id: TEST_ID.User }]);
    expect(writeServerRows(db, [upsert(serverCopy)])).toEqual([]);
    expect(restOf(db)).toEqual([{ user_id: TEST_ID.User, default_rest_sec: 90 }]);
    expect(readDeferredRows(db).map((r) => r.id)).toEqual([TEST_ID.User]);
  });
});
