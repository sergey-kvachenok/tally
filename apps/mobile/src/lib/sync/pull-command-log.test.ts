import { COMMAND_KIND } from '@tally/shared/commands';
import {
  makeCommand,
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { isForeignApplied, markForeignApplied } from '../db/applied-foreign';
import { SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import type { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { COMMAND_LOG_TABLE } from './constants';
import { bookmarkAt as bookmark, createPullHarness as setup } from './testing/pull-harness';

describe('pull: other devices’ commands', () => {
  const REF = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card };
  const seedWorkout = (db: ReturnType<typeof openMigratedNodeDb>): void => {
    const rows = {
      workouts: [makeWorkout()],
      workout_exercises: [makeWorkoutExercise()],
      sets: [makeSet()],
    };
    writeRowChanges(db, seedChanges(rows));
  };
  const logRow = (n: number, kind: typeof COMMAND_KIND.DeleteSet) => ({
    command_id: testUuid(n),
    device_id: TEST_ID.OtherDevice,
    result: 'applied',
    applied_at: testIsoAt(n),
    payload: makeCommand(kind, REF, { commandId: testUuid(n), deviceId: TEST_ID.OtherDevice }),
  });

  it('a first pull replays nothing and bookmarks the command log at the pull bound', async () => {
    const { db, server, pull } = setup();
    seedWorkout(db);
    server.rows[COMMAND_LOG_TABLE] = [logRow(600, COMMAND_KIND.DeleteSet)];
    expect(await pull()).toMatchObject({ ok: true, commands: 0 });
    expect(bookmark(db, COMMAND_LOG_TABLE)).toBe(server.bound);
  });

  it('a DeleteSet missed by Realtime removes the local row', async () => {
    const { db, server, pull } = setup();
    seedWorkout(db);
    writeSyncMeta(db, `${SYNC_META_KEY.LastPullAt}:${COMMAND_LOG_TABLE}`, testIsoAt(1));
    server.rows[COMMAND_LOG_TABLE] = [logRow(600, COMMAND_KIND.DeleteSet)];
    expect(await pull()).toMatchObject({ ok: true, commands: 1 });
    expect(db.all('select id from sets')).toEqual([]);
    expect(bookmark(db, COMMAND_LOG_TABLE)).toBe(testIsoAt(600));
  });

  it('a command the phone cannot apply is skipped and reported', async () => {
    const { db, server, pull, reported } = setup();
    writeSyncMeta(db, `${SYNC_META_KEY.LastPullAt}:${COMMAND_LOG_TABLE}`, testIsoAt(1));
    server.rows[COMMAND_LOG_TABLE] = [logRow(600, COMMAND_KIND.DeleteSet)];
    expect(await pull()).toMatchObject({ ok: true, commands: 1 });
    expect(reported).toEqual(['foreign_command']);
  });

  it('a command Realtime applied before a restart is not applied again', async () => {
    const { db, server, pull, reported } = setup();
    writeSyncMeta(db, `${SYNC_META_KEY.LastPullAt}:${COMMAND_LOG_TABLE}`, testIsoAt(1));
    markForeignApplied(db, testUuid(600), testIsoAt(600));
    server.rows[COMMAND_LOG_TABLE] = [logRow(600, COMMAND_KIND.DeleteSet)];
    expect(await pull()).toMatchObject({ ok: true, commands: 1 });
    expect(reported).toEqual([]);
    // The bookmark is at 600 now: the id stays until the bookmark passes it.
    expect(isForeignApplied(db, testUuid(600))).toBe(true);
    server.rows[COMMAND_LOG_TABLE] = [{ ...logRow(601, COMMAND_KIND.DeleteSet) }];
    await pull();
    expect(isForeignApplied(db, testUuid(600))).toBe(false);
  });
});
