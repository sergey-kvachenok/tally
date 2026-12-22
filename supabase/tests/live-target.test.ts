import { describe, expect, it } from 'vitest';

import { resolveLiveTarget } from '../live/live-target';

// The live check makes accounts and injects a failure: it may touch the dev project or a local stack
// asked for by name, nothing else.

const DEV = 'a'.repeat(20);
const OTHER = 'b'.repeat(20);
const urlOf = (ref: string) => `https://${ref}.supabase.co`;
const LOCAL_URL = 'http://127.0.0.1:54321';

const env = (changes: Record<string, string | undefined> = {}) => ({
  EXPO_PUBLIC_ENV: 'dev',
  EXPO_PUBLIC_SUPABASE_URL: urlOf(DEV),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'key',
  SUPABASE_PROJECT_REF_DEV: DEV,
  SUPABASE_PROJECT_REF_PROD: OTHER,
  SUPABASE_ACCESS_TOKEN: 'token',
  ...changes,
});

describe('the target of the live check', () => {
  it('is the dev project the environment names', () => {
    expect(resolveLiveTarget(env(), false)).toEqual({
      url: urlOf(DEV),
      anonKey: 'key',
      projectRef: DEV,
    });
  });

  it('is a local stack only when asked for', () => {
    const local = env({ EXPO_PUBLIC_SUPABASE_URL: LOCAL_URL });
    expect(resolveLiveTarget(local, true)).toEqual({
      url: LOCAL_URL,
      anonKey: 'key',
      projectRef: null,
    });
    expect(() => resolveLiveTarget(local, false)).toThrow(/^refused: /);
    expect(() => resolveLiveTarget(env(), true)).toThrow(/^refused: /);
  });

  it.each([
    ['another project', { EXPO_PUBLIC_SUPABASE_URL: urlOf(OTHER) }],
    ['a host that only starts like it', { EXPO_PUBLIC_SUPABASE_URL: `${urlOf(DEV)}.example.com` }],
    ['the prod environment', { EXPO_PUBLIC_ENV: 'prod' }],
    ['the prod ref under the dev name', { SUPABASE_PROJECT_REF_PROD: DEV }],
    ['no ref', { SUPABASE_PROJECT_REF_DEV: undefined }],
    ['no access token of its own', { SUPABASE_ACCESS_TOKEN: '' }],
  ])('is refused for %s', (_, changes) => {
    expect(() => resolveLiveTarget(env(changes), false)).toThrow(/^refused: /);
  });
});
