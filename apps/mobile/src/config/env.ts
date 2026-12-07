import { z } from 'zod';

// The only reader of EXPO_PUBLIC_* in the app. Inlined by Metro at build time, so each
// variable must be referenced by its full name.

export const APP_ENV = { Dev: 'dev', Prod: 'prod' } as const;

const envSchema = z.object({
  EXPO_PUBLIC_ENV: z.enum([APP_ENV.Dev, APP_ENV.Prod]),
  EXPO_PUBLIC_SUPABASE_URL: z.url(),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  EAS_UPDATE_CHANNEL: z.enum(['dev', 'prod']).optional(),
});
export type Env = z.infer<typeof envSchema>;

export const readEnv = (raw: Record<string, string | undefined>): Env => {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    // Loud degradation: a misconfigured build must not start against the wrong project.
    throw new Error(`Invalid EXPO_PUBLIC_* configuration: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
};

let cached: Env | undefined;

/** Parsed once on first use so a bad value fails the first screen, not the module graph. */
export const getEnv = (): Env => {
  cached ??= readEnv({
    EXPO_PUBLIC_ENV: process.env.EXPO_PUBLIC_ENV,
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EAS_UPDATE_CHANNEL: process.env.EAS_UPDATE_CHANNEL,
  });
  return cached;
};

/** Error reporting's DSN: off (unset or empty: dev, tests, web preview), on, or malformed. */
export type SentryDsn =
  | { readonly kind: 'off' }
  | { readonly kind: 'on'; readonly dsn: string }
  | { readonly kind: 'invalid'; readonly detail: string };

const SENTRY_DSN_OFF: SentryDsn = { kind: 'off' };

/** Kept apart from readEnv: a broken Supabase configuration must still reach Sentry. */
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
