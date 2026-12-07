import { createClient } from '@supabase/supabase-js';

import { withRequestTimeout } from '../request-timeout';
import { requireSession } from '../session-gateway';
import { createSupabaseGateway, type SyncGateway } from '../supabase-gateway';
import { FAKE_ACCESS_TOKEN } from './fake-gateway';
import { type ManualTimers, manualTimers } from './fakes';

// A real supabase-js client whose connection never answers (a request sent into a dead
// link), behind the request timeout with timers the test fires: what the app's client does
// when the network dies mid-request.

export type HangingClient = {
  readonly gateway: SyncGateway;
  /** The request timeouts; runNext() makes the oldest pending request time out. */
  readonly timers: ManualTimers;
};

const NEVER: typeof fetch = () => new Promise<Response>(() => undefined);

export const hangingClient = (): HangingClient => {
  const timers = manualTimers();
  const client = createClient('http://localhost:54321', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: withRequestTimeout(NEVER, timers) },
  });
  const gateway = requireSession(createSupabaseGateway(client), () =>
    Promise.resolve(FAKE_ACCESS_TOKEN),
  );
  return { gateway, timers };
};
