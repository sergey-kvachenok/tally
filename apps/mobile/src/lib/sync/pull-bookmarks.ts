import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { type PullBookmarkKey, readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { COMMAND_LOG_TABLE } from './constants';

// Pull bookmarks, one per scope: each mirrored table (by updated_at) and the command log of
// other devices (by applied_at). A scope without its own bookmark starts from the single
// bookmark of earlier versions, so an upgrade neither re-reads nor skips anything.

export type PullScope = TableName | typeof COMMAND_LOG_TABLE;

const keyOf = (scope: PullScope): PullBookmarkKey => `${SYNC_META_KEY.LastPullAt}:${scope}`;

export const readPullBookmark = (db: LocalDb, scope: PullScope): string | null =>
  readSyncMeta(db, keyOf(scope)) ?? readSyncMeta(db, SYNC_META_KEY.LastPullAt);

export const writePullBookmark = (db: LocalDb, scope: PullScope, value: string): void => {
  writeSyncMeta(db, keyOf(scope), value);
};
