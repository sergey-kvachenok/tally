import type { TableName } from '@tally/shared/model';
import { z } from 'zod';

import type { LocalDb } from '../db/local-db';
import { type PullBookmarkKey, readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { COMMAND_LOG_TABLE } from './constants';
import type { PullCursor } from './pull-pages';

// Pull bookmarks, one per scope: each mirrored table (by updated_at, key) and the command
// log of other devices (by applied_at, command_id); stored as JSON { at, key }. A scope
// without its own bookmark starts from the single timestamp of earlier versions (with the
// smallest key, so rows at that instant are read again, harmlessly): an upgrade skips nothing.

export type PullScope = TableName | typeof COMMAND_LOG_TABLE;

const cursorSchema = z.object({ at: z.string(), key: z.string() });

/** Every key is a uuid; the nil uuid sorts before all of them. */
export const FIRST_KEY = '00000000-0000-0000-0000-000000000000';

const keyOf = (scope: PullScope): PullBookmarkKey => `${SYNC_META_KEY.LastPullAt}:${scope}`;

const jsonOf = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

/** A stored cursor; an earlier version's bare timestamp starts at its first key. */
const parseCursor = (value: string): PullCursor => {
  const parsed = cursorSchema.safeParse(jsonOf(value));
  return parsed.success ? parsed.data : { at: value, key: FIRST_KEY };
};

export const readPullBookmark = (db: LocalDb, scope: PullScope): PullCursor | null => {
  const value = readSyncMeta(db, keyOf(scope)) ?? readSyncMeta(db, SYNC_META_KEY.LastPullAt);
  return value === null ? null : parseCursor(value);
};

export const writePullBookmark = (db: LocalDb, scope: PullScope, cursor: PullCursor): void => {
  writeSyncMeta(db, keyOf(scope), JSON.stringify(cursor));
};
