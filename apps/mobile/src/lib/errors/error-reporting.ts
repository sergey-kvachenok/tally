import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import type { SentryDsn } from '../../config/env';
import { ERROR_KIND, type ErrorKind } from './constants';
import { errorDetail } from './error-detail';
import { attachRemoteSink, reportError } from './error-sink';
import { REPORT_TAG, reportEventOf } from './report-event';

// Sentry for the phone app (project tally-mobile). Starts only with a DSN; release and dist are the
// runtime version (fingerprint), so an OTA update and its native build share them. What is sent, and
// what a report holds: decisions/local-data.md, "Errors".

const appEnvironment = (): string | undefined => {
  const extra: Record<string, unknown> = Constants.expoConfig?.extra ?? {};
  return typeof extra.appEnv === 'string' ? extra.appEnv : undefined;
};

/** The SDK's integration that drops an event like the one before it. */
const SDK_DEDUPE = 'Dedupe';

/** Whether this failure (kind, operation and cause) is the first of its like since the start. */
const createFirstTime = () => {
  const seen = new Set<string>();
  return (kind: ErrorKind, operation: string, cause: unknown): boolean => {
    const type = cause instanceof Error ? cause.name : typeof cause;
    const failure = JSON.stringify([kind, operation, type, errorDetail(cause)]);
    if (seen.has(failure)) return false;
    seen.add(failure);
    return true;
  };
};

/** Starts Sentry when the build has a DSN; false (and no SDK work) without one. */
export const startErrorReporting = (dsn: SentryDsn): boolean => {
  if (dsn.kind === 'invalid') {
    reportError(ERROR_KIND.ErrorReporting, 'did not start', dsn.detail);
  }
  if (dsn.kind !== 'on') return false;
  const isFirst = createFirstTime();
  const runtime = Updates.runtimeVersion ?? undefined;
  const environment = appEnvironment();
  Sentry.init({
    dsn: dsn.dsn,
    ...(environment === undefined ? {} : { environment }),
    ...(runtime === undefined ? {} : { release: runtime, dist: runtime }),
    // The switches below reach the native SDKs too, whose crashes beforeSend does not see.
    // Still the one they read; its successor (dataCollection) is JS only here.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    enableAutoSessionTracking: false,
    enableAutoPerformanceTracing: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // The SDK's own check for repeats does not see the operation: it would drop another failure.
    integrations: (all) => all.filter(({ name }) => name !== SDK_DEDUPE),
    beforeSend: (event, { originalException }) => {
      // A failure the app reported is counted below; without its tag Sentry caught it itself.
      const isReported = event.tags?.[REPORT_TAG.Kind] !== undefined;
      if (!isReported && !isFirst(ERROR_KIND.Crash, '', originalException)) return null;
      return reportEventOf(event);
    },
  });
  attachRemoteSink((kind, operation, cause) => {
    if (!isFirst(kind, operation, cause)) return;
    Sentry.captureException(cause instanceof Error ? cause : new Error(errorDetail(cause)), {
      tags: { [REPORT_TAG.Kind]: kind, [REPORT_TAG.Operation]: operation },
    });
  });
  return true;
};
