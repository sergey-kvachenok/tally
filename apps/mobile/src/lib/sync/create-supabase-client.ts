import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

import type { Timers } from '../runtime/system-timers';
import { withRequestTimeout } from './request-timeout';

// The one way a Supabase client is made: its session persisted in the given storage (so the
// phone's user survives restarts) and every request of it timed out (request-timeout.ts). It
// refreshes no token by itself: the SDK's own refresh runs an interval for as long as the process
// lives. A read of the session refreshes an expired one. The app passes its key-value store and the
// device's fetch (supabase-client.ts); tests pass their own.

export type ServerClient = SupabaseClient;

type ClientDeps = {
  readonly url: string;
  readonly anonKey: string;
  readonly storage: SupportedStorage;
  readonly fetch: typeof fetch;
  readonly timers: Timers;
};

export const createServerClient = (deps: ClientDeps): ServerClient => {
  // supabase-js types an untyped database with `any` generics; no database types are generated
  // here, since a call names its function from client-rpc.generated.ts and a schema checks every row
  // that is read (server-rows.ts, catalog-fetch.ts).
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  return createClient(deps.url, deps.anonKey, {
    auth: {
      storage: deps.storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    // Every request settles: PostgREST and the auth refresh time out alike.
    global: { fetch: withRequestTimeout(deps.fetch, deps.timers) },
  });
};
