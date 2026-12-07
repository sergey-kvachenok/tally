import { fixedClock, TEST_ID } from '@tally/shared/testing';

import { readSyncMeta, SYNC_META_KEY } from '../../db/sync-meta';
import type { LocalDb } from '../../db/local-db';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { createAppStore } from '../../store/app-store';
import { PULL_PAGE_SIZE } from '../constants';
import { pullChanges } from '../pull';
import type { SyncErrorKind } from '../report-sync-error';
import { createFakeServer } from './fakes';
import { fakeGateway } from './fake-gateway';

// pullChanges over a fresh database and the fake server (online); reports kept by kind.

export const createPullHarness = (pageSize = PULL_PAGE_SIZE) => {
  const db = openMigratedNodeDb();
  const server = createFakeServer();
  server.online = true;
  const reported: SyncErrorKind[] = [];
  const gateway = fakeGateway(server);
  const pull = () =>
    pullChanges({
      db,
      store: createAppStore(),
      userId: TEST_ID.User,
      deviceId: TEST_ID.Device,
      clock: fixedClock(),
      pullBound: gateway.pullBound,
      selectByIds: gateway.selectByIds,
      selectTablePage: gateway.selectTablePage,
      selectForeignCommands: gateway.selectForeignCommands,
      report: (kind) => reported.push(kind),
      pageSize,
    });
  return { db, server, pull, reported };
};

/** The bookmark's instant (bookmarks are { at, key } cursors). */
export const bookmarkAt = (db: LocalDb, scope: string): string | null => {
  const value = readSyncMeta(db, `${SYNC_META_KEY.LastPullAt}:${scope}`);
  return value === null ? null : (JSON.parse(value) as { at: string }).at;
};
