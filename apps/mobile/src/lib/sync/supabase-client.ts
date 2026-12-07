import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Storage } from 'expo-sqlite/kv-store';

import { getEnv } from '@/config/env';

import { withRequestTimeout } from './request-timeout';
import { SYSTEM_TIMERS } from '../runtime/system-timers';

// The app's one Supabase client. The session persists in expo-sqlite's key-value store, so
// the anonymous user survives restarts (a new sign-in would be a new, empty account). Every
// request times out (request-timeout.ts).

let client: SupabaseClient | null = null;

export const getSupabase = (): SupabaseClient => {
  if (client) return client;
  const env = getEnv();
  client = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY, {
    auth: {
      storage: Storage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    // Every request settles: PostgREST, Edge Functions and the auth refresh time out alike.
    global: { fetch: withRequestTimeout(fetch, SYSTEM_TIMERS) },
  });
  return client;
};
