import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, makeWorkout, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snakeOf } from '../db/row-mapper';
import { pullChanges, type SelectSince } from './pull';

/** A server row as PostgREST returns it: snake_case keys, JSON booleans. */
const serverRow = (row: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [snakeOf(key), value]));

const selectFrom =
  (
    rows: Partial<Record<string, Record<string, unknown>[]>>,
    seen: (string | null)[] = [],
  ): SelectSince =>
  (table, since) => {
    seen.push(since);
    return Promise.resolve({ ok: true, rows: rows[table] ?? [] });
  };

describe('pull', () => {
  it('writes server rows through the mirror and bookmarks the newest updated_at', async () => {
    const db = openMigratedNodeDb();
    const workout = makeWorkout({ updatedAt: testIsoAt(30), clientTs: testIsoAt(20) });
    const settings = {
      ...serverRow(makeSettings({ soundEnabled: false })),
      updated_at: testIsoAt(40),
      client_ts: testIsoAt(40),
    };
    const result = await pullChanges(
      db,
      selectFrom({ workouts: [serverRow(workout)], user_settings: [settings] }),
    );
    expect(result).toEqual({ ok: true, rows: 2, lastPullAt: testIsoAt(40), issues: [] });
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getWorkout(TEST_ID.Workout)).toEqual(workout);
    expect(model.getSettings(TEST_ID.User)?.soundEnabled).toBe(false);
    expect(readSyncMeta(db, SYNC_META_KEY.LastPullAt)).toBe(testIsoAt(40));
  });

  it('asks every table for rows after the bookmark', async () => {
    const db = openMigratedNodeDb();
    writeSyncMeta(db, SYNC_META_KEY.LastPullAt, testIsoAt(5));
    const seen: (string | null)[] = [];
    await pullChanges(db, selectFrom({}, seen));
    expect(seen).toEqual([testIsoAt(5), testIsoAt(5), testIsoAt(5), testIsoAt(5)]);
    expect(readSyncMeta(db, SYNC_META_KEY.LastPullAt)).toBe(testIsoAt(5));
  });

  it('keeps the bookmark and writes nothing when a select fails or a row is unreadable', async () => {
    const db = openMigratedNodeDb();
    const workoutRow = serverRow(makeWorkout({ updatedAt: testIsoAt(9) }));
    const failing: SelectSince = (table) => {
      if (table === TABLE_NAME.Sets) return Promise.resolve({ ok: false, detail: 'timeout' });
      const rows = table === TABLE_NAME.Workouts ? [workoutRow] : [];
      return Promise.resolve({ ok: true, rows });
    };
    expect(await pullChanges(db, failing)).toEqual({ ok: false, detail: 'timeout' });
    const bad = await pullChanges(db, selectFrom({ workouts: [{ id: 'nope' }] }));
    expect(bad.ok).toBe(false);
    expect(readSyncMeta(db, SYNC_META_KEY.LastPullAt)).toBeNull();
    expect(createSqliteReadModel(db, TEST_ID.User).getWorkout(TEST_ID.Workout)).toBeNull();
  });
});
