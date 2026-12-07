import { describe, expect, it } from 'vitest';

import { readEnv, readSentryDsn } from './env';

describe('readEnv', () => {
  it('refuses a build without a Supabase URL', () => {
    expect(() =>
      readEnv({ EXPO_PUBLIC_ENV: 'dev', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon' }),
    ).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });
});

describe('readSentryDsn', () => {
  it('is off when unset or empty, on for a URL, invalid for anything else', () => {
    expect(readSentryDsn(undefined)).toEqual({ kind: 'off' });
    expect(readSentryDsn('  ')).toEqual({ kind: 'off' });
    expect(readSentryDsn('https://key@o1.ingest.sentry.io/2')).toEqual({
      kind: 'on',
      dsn: 'https://key@o1.ingest.sentry.io/2',
    });
    expect(readSentryDsn('not a dsn').kind).toBe('invalid');
  });
});
