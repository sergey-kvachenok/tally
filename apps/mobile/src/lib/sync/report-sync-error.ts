// The one sink of sync failures that nothing else surfaces (degradation is loud): a refused
// repair, an unreadable server row, a failed send or pull, a device that cannot register,
// a runtime that did not start. Tests inject their own; the app logs with a stable prefix.

export const SYNC_ERROR_PREFIX = '[tally:sync]';

export const SYNC_ERROR_KIND = {
  Flush: 'flush',
  Repair: 'repair',
  Pull: 'pull',
  UnreadableRow: 'unreadable_row',
  ForeignCommand: 'foreign_command',
  DeviceRegistration: 'device_registration',
  Runtime: 'runtime',
  LocalApply: 'local_apply',
} as const;
export type SyncErrorKind = (typeof SYNC_ERROR_KIND)[keyof typeof SYNC_ERROR_KIND];

export type ReportSyncError = (kind: SyncErrorKind, detail: string) => void;

/** The app's sink: console.error, which the dev client and crash logs keep. */
export const consoleSyncErrorReporter: ReportSyncError = (kind, detail) => {
  console.error(`${SYNC_ERROR_PREFIX} ${kind}: ${detail}`);
};
