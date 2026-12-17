import { reportError } from '../errors/error-sink';

// Failures that nothing else surfaces (degradation is loud): a local apply that threw, a
// runtime that did not start. Tests inject their own; the app hands them to the error sink.

export const SYNC_ERROR_KIND = {
  Runtime: 'runtime',
  LocalApply: 'local_apply',
} as const;
export type SyncErrorKind = (typeof SYNC_ERROR_KIND)[keyof typeof SYNC_ERROR_KIND];

export type ReportSyncError = (kind: SyncErrorKind, detail: string) => void;

/** The app's reporter: the error sink (console, and Sentry tagged with the kind when on). */
export const appSyncErrorReporter: ReportSyncError = (kind, detail) => {
  reportError(kind, detail);
};
