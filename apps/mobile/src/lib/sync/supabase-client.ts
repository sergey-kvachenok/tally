import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Storage } from 'expo-sqlite/kv-store';

import { getEnv } from '@/config/env';

// The app's one Supabase client. The session persists in expo-sqlite's key-value store, so
// the anonymous user survives restarts (a new sign-in would be a new, empty account).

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
  });
  return client;
};
