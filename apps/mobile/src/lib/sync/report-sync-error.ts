import type { LocalDb } from '../db/local-db';
import { healCorruptTouched } from '../db/outbox';
import type { RowWriteIssue } from '../db/write-server-rows';
import { reportError } from '../errors/error-sink';

// Sync failures that nothing else surfaces (degradation is loud): a failed retry or discard,
// an unreadable server row, a failed send or pull, a command stuck at the head of the queue,
// a device that cannot register, a lost session, a runtime that did not start. Tests inject
// their own; the app hands them to the error sink.

export const SYNC_ERROR_KIND = {
  Flush: 'flush',
  /** The head command failed SAVE_RETRY_ALERT_ATTEMPTS sends: reported once, still retried. */
  SaveStuck: 'save_stuck',
  /** A rule refused a low-priority (telemetry) command: it left the outbox. */
  DroppedRefusal: 'dropped_refusal',
  /** "Retry" or "Discard" of the not-saved commands, or its "Undo", failed. */
  Quarantine: 'quarantine',
  /** A banner button's action threw or rejected (they never should); the buttons come back. */
  BannerAction: 'banner_action',
  /** The stored user's session is gone: sync stopped (never a new anonymous sign-in). */
  SignedOut: 'signed_out',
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

/** The app's reporter: the error sink (console, and Sentry tagged with the kind when on). */
export const appSyncErrorReporter: ReportSyncError = (kind, detail) => {
  reportError(kind, detail);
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
