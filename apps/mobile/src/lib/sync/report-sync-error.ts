import type { LocalDb } from '../db/local-db';
import { healCorruptTouched } from '../db/outbox';
import type { RowWriteIssue } from '../db/write-server-rows';

// The one sink of sync failures that nothing else surfaces (degradation is loud): a refused
// repair, an unreadable server row, a failed send or pull, a device that cannot register,
// a runtime that did not start. Tests inject their own; the app logs with a stable prefix.

export const SYNC_ERROR_PREFIX = '[tally:sync]';

export const SYNC_ERROR_KIND = {
  Flush: 'flush',
  Repair: 'repair',
  Pull: 'pull',
  PullBoundLag: 'pull_bound_lag',
  UnreadableRow: 'unreadable_row',
  RowWrite: 'row_write',
  CorruptOutboxRow: 'corrupt_outbox_row',
  ForeignCommand: 'foreign_command',
  DeviceRegistration: 'device_registration',
  Runtime: 'runtime',
  LocalApply: 'local_apply',
  /** A command, or the "Undo" of one, too large for one envelope: refused or not offered. */
  EnvelopeTooLarge: 'envelope_too_large',
} as const;
export type SyncErrorKind = (typeof SYNC_ERROR_KIND)[keyof typeof SYNC_ERROR_KIND];

export type ReportSyncError = (kind: SyncErrorKind, detail: string) => void;

/** The app's sink: console.error, which the dev client and crash logs keep. */
export const consoleSyncErrorReporter: ReportSyncError = (kind, detail) => {
  console.error(`${SYNC_ERROR_PREFIX} ${kind}: ${detail}`);
};

/** Each row SQLite refused, reported once. */
export const reportRowIssues = (
  report: ReportSyncError,
  issues: readonly RowWriteIssue[],
): void => {
  for (const { table, id, error } of issues)
    report(SYNC_ERROR_KIND.RowWrite, `${table} ${id}: ${error}`);
};

/** Heals outbox rows with an unreadable touched column, each reported once. */
export const healOutbox = (db: LocalDb, report: ReportSyncError): void => {
  for (const id of healCorruptTouched(db)) {
    report(SYNC_ERROR_KIND.CorruptOutboxRow, `${id}: touched rows unreadable, reset`);
  }
};
