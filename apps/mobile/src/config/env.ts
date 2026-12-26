import { z } from 'zod';

// The only reader of EXPO_PUBLIC_* in the app. Inlined by Metro at build time, so each
// variable must be referenced by its full name.

/** Error reporting's DSN: off (unset or empty: dev, tests, web preview), on, or malformed. */
export type SentryDsn =
  | { readonly kind: 'off' }
  | { readonly kind: 'on'; readonly dsn: string }
  | { readonly kind: 'invalid'; readonly detail: string };

const SENTRY_DSN_OFF: SentryDsn = { kind: 'off' };

/** The DSN as the build has it; a malformed one is said, not thrown: the app starts without reports. */
export const readSentryDsn = (raw: string | undefined): SentryDsn => {
  const value = raw?.trim() ?? '';
  if (value === '') return SENTRY_DSN_OFF;
  const parsed = z.url().safeParse(value);
  return parsed.success
    ? { kind: 'on', dsn: parsed.data }
    : { kind: 'invalid', detail: `EXPO_PUBLIC_SENTRY_DSN: ${z.prettifyError(parsed.error)}` };
};

/** EXPO_PUBLIC_SENTRY_DSN of this build (EAS environment variable; .env locally). */
export const getSentryDsn = (): SentryDsn => readSentryDsn(process.env.EXPO_PUBLIC_SENTRY_DSN);
