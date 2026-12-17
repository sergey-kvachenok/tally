import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { makeCommand, makeSettings, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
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
const T = TABLE_NAME.UserSettings;

/** A settings row keyed n; the paging tests need many rows of one table. */
const settingsRow = (n: number, updatedAt: string) =>
  asServerRow({ ...makeSettings({ userId: testUuid(500 + n) }), updatedAt, clientTs: updatedAt });

const stored = (db: ReturnType<typeof setup>['db']) =>
  db.all(`select user_id from ${T} order by user_id`).map((r) => r.user_id);

describe('pull: tables', () => {
  it('writes server rows and bookmarks the table at its last updated_at', async () => {
    const { db, server, pull } = setup();
    const settings = makeSettings({ soundEnabled: false });
    server.rows.user_settings = [
      asServerRow({ ...settings, updatedAt: testIsoAt(40), clientTs: testIsoAt(40) }),
    ];
    const result = await pull();
    expect(result).toEqual({ ok: true, rows: 1, lastPullAt: server.bound });
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getSettings(TEST_ID.User)?.soundEnabled).toBe(false);
    expect(bookmark(db, T)).toBe(testIsoAt(40));
  });

  it('reads in pages until a short one', async () => {
    const { db, server, pull } = setup(3);
    server.rows.user_settings = [1, 2, 3, 4, 5, 6, 7].map((n) => settingsRow(n, testIsoAt(n)));
    await pull();
    const afters = server.pages
      .filter((p) => p.scope === T)
      .map((p) => p.window.after?.key ?? null);
    expect(afters).toEqual([null, testUuid(503), testUuid(506)]);
    expect(stored(db)).toHaveLength(7);
    expect(bookmark(db, T)).toBe(testIsoAt(7));
  });

  it('a row updated between two page requests never pushes another row out', async () => {
    const { db, server, pull } = setup(3);
    server.rows.user_settings = [1, 2, 3, 4, 5, 6, 7].map((n) => settingsRow(n, testIsoAt(n)));
    let pages = 0;
    server.afterPage = (scope) => {
      if (scope !== T || (pages += 1) !== 1) return;
      // Row 2, already read on page 1, is edited on the server before page 2 is asked for.
      server.rows.user_settings = (server.rows.user_settings ?? []).map((row, i) =>
        i === 1 ? { ...row, updated_at: testIsoAt(8), client_ts: testIsoAt(8) } : row,
      );
    };
    await pull();
    expect(stored(db)).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => testUuid(500 + n)));
    expect(bookmark(db, T)).toBe(testIsoAt(8));
  });

  it('reads only rows strictly before the pull bound', async () => {
    const { db, server, pull } = setup();
    server.bound = testIsoAt(10);
    server.rows.user_settings = [settingsRow(1, testIsoAt(5)), settingsRow(2, testIsoAt(10))];
    await pull();
    expect(bookmark(db, T)).toBe(testIsoAt(5));
    expect(stored(db)).toEqual([testUuid(501)]);
    server.bound = testIsoAt(20);
    await pull();
    expect(stored(db)).toEqual([testUuid(501), testUuid(502)]);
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
    writeRowChanges(db, seedChanges({ user_settings: [makeSettings({ defaultRestSec: 90 })] }));
    const edit = makeCommand(COMMAND_KIND.UpdateSettings, { defaultRestSec: 90 });
    enqueueCommand(db, edit, [{ table: T, id: TEST_ID.User }]);
    server.rows.user_settings = [
      asServerRow({
        ...makeSettings({ defaultRestSec: 120 }),
        updatedAt: testIsoAt(3),
        clientTs: testIsoAt(3),
      }),
    ];
    await pull();
    expect(db.all(`select default_rest_sec from ${T}`)).toEqual([{ default_rest_sec: 90 }]);
  });

  it('keeps the bookmarks on a failed select; skips and reports an unreadable row', async () => {
    const { db, server, pull, reported } = setup();
    server.selectsFail = true;
    expect((await pull()).ok).toBe(false);
    server.selectsFail = false;
    server.rows.user_settings = [{ user_id: 'nope', updated_at: testIsoAt(9) }];
    expect((await pull()).ok).toBe(true);
    expect(reported).toEqual(['unreadable_row']);
    expect(stored(db)).toEqual([]);
  });
});
