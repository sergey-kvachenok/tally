import { ERROR_LOG_PREFIX, type ErrorKind, IS_SENT } from './constants';
import { errorDetail } from './error-detail';

// The one sink of failures nothing else surfaces (degradation is loud): every report goes to
// the console and, when its kind is sent and error reporting started with a DSN, to Sentry. The only
// file allowed to call console (eslint no-console). Sentry itself stays out of this file so pure modules
// and tests import the sink without a native SDK.

/**
 * Reports one failure: its kind, what failed (a constant text or the kind of a command, never data of the
 * user) and why: what was caught, or a text.
 */
export type ReportError = (kind: ErrorKind, operation: string, cause: unknown) => void;

/** Sentry in the app (error-reporting.ts); nothing until it started. */
let remote: ReportError | null = null;

/** Set by startErrorReporting; null turns forwarding off (tests). */
export const attachRemoteSink = (sink: ReportError | null): void => {
  remote = sink;
};

export const reportError: ReportError = (kind, operation, cause) => {
  console.error(`${ERROR_LOG_PREFIX} ${kind}: ${operation}: ${errorDetail(cause)}`);
  if (IS_SENT[kind]) remote?.(kind, operation, cause);
};
