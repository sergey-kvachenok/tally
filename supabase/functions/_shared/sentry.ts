// Sentry for the Edge Functions (project tally-edge). Starts only when the function secret
// SENTRY_DSN is set; without it every report resolves at once and nothing is sent. No PII:
// no user fields, no request headers; default integrations off (one isolate serves many
// requests, so request-scoped data must not leak between them).
import * as Sentry from 'npm:@sentry/deno@11.23.0';

import { FAILURE_KIND, FLUSH_TIMEOUT_MS, TRACES_SAMPLE_RATE } from './constants.ts';
import type { ReportFailure } from './with-error-reporting.ts';

const reportNothing: ReportFailure = () => Promise.resolve();

/** The reporter of one function: Sentry with a DSN, a no-op without one. */
export const startSentry = (dsn: string | undefined, functionName: string): ReportFailure => {
  if (dsn === undefined || dsn.trim() === '') return reportNothing;
  Sentry.init({
    dsn,
    defaultIntegrations: false,
    dataCollection: { userInfo: false, httpHeaders: false },
    tracesSampleRate: TRACES_SAMPLE_RATE,
  });
  Sentry.setTag('function', functionName);
  return async (failure) => {
    if (failure.kind === FAILURE_KIND.Exception) {
      Sentry.captureException(failure.error, { tags: { kind: failure.kind } });
    } else {
      Sentry.captureMessage(`${functionName} answered ${failure.status} ${failure.code}`, {
        level: 'error',
        tags: { kind: failure.kind, status: String(failure.status), code: failure.code },
        ...(failure.message === undefined ? {} : { extra: { message: failure.message } }),
      });
    }
    await Sentry.flush(FLUSH_TIMEOUT_MS);
  };
};
