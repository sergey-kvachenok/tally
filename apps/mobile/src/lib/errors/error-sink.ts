import { ERROR_LOG_PREFIX } from './constants';

// The one sink of failures nothing else surfaces (degradation is loud): every report goes to
// the console and, once error reporting started with a DSN, to Sentry. The only file allowed
// to call console (eslint no-console). Sentry itself stays out of this file so pure modules
// and tests import the sink without a native SDK.

/** What the sink forwards to: Sentry in the app (error-reporting.ts); nothing until started. */
export type RemoteErrorSink = {
  readonly message: (kind: string, detail: string) => void;
  readonly exception: (kind: string, error: unknown, detail: string) => void;
  readonly identify: (userId: string) => void;
};

let remote: RemoteErrorSink | null = null;

/** Set by startErrorReporting; null turns forwarding off (tests). */
export const attachRemoteSink = (sink: RemoteErrorSink | null): void => {
  remote = sink;
};

/** Reports one failure under a stable kind (a Sentry tag); with `error`, its stack goes too. */
export const reportError = (kind: string, detail: string, error?: unknown): void => {
  console.error(`${ERROR_LOG_PREFIX} ${kind}: ${detail}`);
  if (error === undefined) remote?.message(kind, detail);
  else remote?.exception(kind, error, detail);
};

/** Ties later reports to the anonymous user id; nothing else about the user is sent. */
export const identifyUser = (userId: string): void => {
  remote?.identify(userId);
};
