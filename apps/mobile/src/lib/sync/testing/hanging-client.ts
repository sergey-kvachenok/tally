import { createClient } from '@supabase/supabase-js';

import type { InvokeFunction } from '../apply-commands-transport';
import { withRequestTimeout } from '../request-timeout';
import { type ManualTimers, manualTimers } from './fakes';

// A real supabase-js client on a dead link, behind the request timeout with timers the test
// fires: a request that never gets an answer, or one whose headers arrive and whose body
// never ends (the link dies mid-body). What the app's client does when the network dies.

export const DEAD_LINK = { NoAnswer: 'no answer', StalledBody: 'stalled body' } as const;
export type DeadLink = (typeof DEAD_LINK)[keyof typeof DEAD_LINK];

export type HangingClient = {
  /** The client's Edge Function call, as the transport takes it. */
  readonly invoke: InvokeFunction;
  /** The request timeouts; runNext() makes the oldest pending request time out. */
  readonly timers: ManualTimers;
};

/** Headers now, then a JSON body that never ends. */
const stalledBody = (): Promise<Response> =>
  Promise.resolve(
    new Response(new ReadableStream({ start: () => undefined }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );

const deadFetch =
  (link: DeadLink): typeof fetch =>
  () =>
    link === DEAD_LINK.NoAnswer ? new Promise<Response>(() => undefined) : stalledBody();

const NO_SESSION_HANDLING = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

export const hangingClient = (link: DeadLink = DEAD_LINK.NoAnswer): HangingClient => {
  const timers = manualTimers();
  const client = createClient('http://localhost:54321', 'anon-key', {
    auth: NO_SESSION_HANDLING,
    global: { fetch: withRequestTimeout(deadFetch(link), timers) },
  });
  const invoke: InvokeFunction = (name, body) =>
    client.functions.invoke(name, { body: body as object });
  return { invoke, timers };
};
