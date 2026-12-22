import { Storage } from 'expo-sqlite/kv-store';

import { getEnv } from '@/config/env';

import { createServerClient, type ServerClient } from './create-supabase-client';
import { SYSTEM_TIMERS } from '../runtime/system-timers';

// The app's one Supabase client. The session persists in expo-sqlite's key-value store, so the
// anonymous user survives restarts (a new sign-in would be a new, empty account).

let client: ServerClient | null = null;

export const getSupabase = (): ServerClient => {
  if (client) return client;
  const env = getEnv();
  client = createServerClient({
    url: env.EXPO_PUBLIC_SUPABASE_URL,
    anonKey: env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    storage: Storage,
    fetch,
    timers: SYSTEM_TIMERS,
  });
  return client;
};
