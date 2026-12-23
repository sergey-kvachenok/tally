import type { LocalDb } from './local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from './sync-meta';

// The clientTs of what the phone writes (decisions/offline.md, "Send order"): the wall clock's time, but
// never earlier than the last one it issued, so a clock that went back never puts a later change before
// an earlier one. It orders the changes and says nothing of when they were made. Its text sorts like
// the instant (timestampSchema).

/** The clientTs of a change made at `now`; `keepClientTs` records it with the change. */
export const clientTsAt = (db: LocalDb, now: string): string => {
  const last = readSyncMeta(db, SYNC_META_KEY.LastClientTs);
  return last !== null && last > now ? last : now;
};

/** Records an issued clientTs as the last one, in the transaction that writes what carries it. */
export const keepClientTs = (db: LocalDb, clientTs: string): void => {
  writeSyncMeta(db, SYNC_META_KEY.LastClientTs, clientTs);
};
