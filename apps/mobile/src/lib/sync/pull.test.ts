import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  makeCommand,
  makeSet,
  makeSettings,
  makeWorkout,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { asServerRow } from './testing/engine-harness';
import { bookmarkAt, createPullHarness } from './testing/pull-harness';

const setup = createPullHarness;
const bookmark = bookmarkAt;

const setRow = (n: number, updatedAt: string) =>
  asServerRow(makeSet({ id: testUuid(500 + n), setNo: n, updatedAt, clientTs: updatedAt }));

describe('pull: tables', () => {
  it('writes server rows and bookmarks each table at its last updated_at', async () => {
    const { db, server, pull } = setup();
    const workout = makeWorkout({ updatedAt: testIsoAt(30), clientTs: testIsoAt(20) });
    const settings = makeSettings({ soundEnabled: false });
    server.rows.workouts = [asServerRow(workout)];
    server.rows.user_settings = [
      asServerRow({ ...settings, updatedAt: testIsoAt(40), clientTs: testIsoAt(40) }),
    ];
    const result = await pull();
    expect(result).toEqual({ ok: true, rows: 2, commands: 0, lastPullAt: server.bound });
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getWorkout(TEST_ID.Workout)).toEqual(workout);
    expect(model.getSettings(TEST_ID.User)?.soundEnabled).toBe(false);
    expect(bookmark(db, TABLE_NAME.Workouts)).toBe(testIsoAt(30));
    expect(bookmark(db, TABLE_NAME.UserSettings)).toBe(testIsoAt(40));
    expect(bookmark(db, TABLE_NAME.Sets)).toBeNull();
  });

  it('reads in pages until a short one', async () => {
    const { db, server, pull } = setup(3);
    server.rows.sets = [1, 2, 3, 4, 5, 6, 7].map((n) => setRow(n, testIsoAt(n)));
    await pull();
    const afters = server.pages
      .filter((p) => p.scope === TABLE_NAME.Sets)
      .map((p) => p.window.after?.key ?? null);
    expect(afters).toEqual([null, testUuid(503), testUuid(506)]);
    expect(db.all('select count(*) as n from sets')).toEqual([{ n: 7 }]);
    expect(bookmark(db, TABLE_NAME.Sets)).toBe(testIsoAt(7));
  });

  it('a row updated between two page requests never pushes another row out', async () => {
    const { db, server, pull } = setup(3);
    server.rows.sets = [1, 2, 3, 4, 5, 6, 7].map((n) => setRow(n, testIsoAt(n)));
    let pages = 0;
    server.afterPage = (scope) => {
      if (scope !== TABLE_NAME.Sets || (pages += 1) !== 1) return;
      // Set 2, already read on page 1, is edited on the server before page 2 is asked for.
      server.rows.sets = (server.rows.sets ?? []).map((row, i) =>
        i === 1 ? { ...row, updated_at: testIsoAt(8), client_ts: testIsoAt(8) } : row,
      );
    };
    await pull();
    expect(db.all('select set_no from sets order by set_no').map((r) => r.set_no)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(bookmark(db, TABLE_NAME.Sets)).toBe(testIsoAt(8));
  });

  it('reads only rows strictly before the pull bound', async () => {
    const { db, server, pull } = setup();
    server.bound = testIsoAt(10);
    server.rows.sets = [setRow(1, testIsoAt(5)), setRow(2, testIsoAt(10))];
    await pull();
    expect(bookmark(db, TABLE_NAME.Sets)).toBe(testIsoAt(5));
    expect(db.all('select set_no from sets')).toEqual([{ set_no: 1 }]);
    server.bound = testIsoAt(20);
    await pull();
    expect(db.all('select set_no from sets order by set_no')).toEqual([
      { set_no: 1 },
      { set_no: 2 },
    ]);
  });

  it('starts every table from the single bookmark of earlier versions', async () => {
    const { db, server, pull } = setup();
    writeSyncMeta(db, SYNC_META_KEY.LastPullAt, testIsoAt(5));
    await pull();
    const afters = server.pages.map((p) => p.window.after?.at);
    expect(new Set(afters)).toEqual(new Set([testIsoAt(5)]));
  });

  it('never overwrites a row a pending command wrote', async () => {
    const { db, server, pull } = setup();
    writeRowChanges(db, seedChanges({ sets: [makeSet({ reps: 5 })] }));
    const edit = makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout });
    enqueueCommand(db, edit, [{ table: TABLE_NAME.Sets, id: TEST_ID.Set }]);
    server.rows.sets = [asServerRow(makeSet({ reps: 9, updatedAt: testIsoAt(3) }))];
    await pull();
    expect(db.all('select reps from sets')).toEqual([{ reps: 5 }]);
  });

  it('keeps the bookmarks on a failed select; skips and reports an unreadable row', async () => {
    const { db, server, pull, reported } = setup();
    server.selectsFail = true;
    expect((await pull()).ok).toBe(false);
    server.selectsFail = false;
    server.rows.workouts = [{ id: 'nope', updated_at: testIsoAt(9) }];
    expect((await pull()).ok).toBe(true);
    expect(reported).toEqual(['unreadable_row']);
    expect(db.all('select id from workouts')).toEqual([]);
  });
});
