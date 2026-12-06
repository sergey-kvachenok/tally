import { describe, expect, it } from 'vitest';

import { readEnv } from './env';

describe('readEnv', () => {
  it('refuses a build without a Supabase URL', () => {
    expect(() =>
      readEnv({ EXPO_PUBLIC_ENV: 'dev', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon' }),
    ).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });
});
