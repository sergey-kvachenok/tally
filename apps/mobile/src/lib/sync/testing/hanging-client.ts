import { createClient, type SupabaseClientOptions } from '@supabase/supabase-js';

import { withRequestTimeout } from '../request-timeout';
import { requireSession } from '../session-gateway';
import { createSupabaseGateway, type SyncGateway } from '../supabase-gateway';
import type { Timers } from '../../runtime/system-timers';
import { FAKE_ACCESS_TOKEN } from './fake-gateway';
import { type ManualTimers, manualTimers } from './fakes';

// A real supabase-js client on a dead link, behind the request timeout with timers the test
// fires: a request that never gets an answer, or one whose headers arrive and whose body
// never ends (the link dies mid-body). What the app's client does when the network dies.

export const DEAD_LINK = { NoAnswer: 'no answer', StalledBody: 'stalled body' } as const;
export type DeadLink = (typeof DEAD_LINK)[keyof typeof DEAD_LINK];

export type HangingClient = {
  readonly gateway: SyncGateway;
  /** The request timeouts; runNext() makes the oldest pending request time out. */
  readonly timers: ManualTimers;
  /** Commands per apply_commands request, in order. */
  readonly sent: readonly number[];
};

/** Headers now, then a JSON body that never ends. */
const stalledBody = (): Promise<Response> =>
  Promise.resolve(
    new Response(new ReadableStream({ start: () => undefined }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );

/** Commands per apply_commands request, in order (the batch sizes the link was offered). */
const countCommands = (sent: number[], init: RequestInit | undefined): void => {
  if (typeof init?.body !== 'string') return;
  const body: unknown = JSON.parse(init.body);
  const commands = (body as { commands?: unknown } | null)?.commands;
  if (Array.isArray(commands)) sent.push(commands.length);
};

const deadFetch =
  (link: DeadLink, sent: number[]): typeof fetch =>
  (_input, init) => {
    countCommands(sent, init);
    return link === DEAD_LINK.NoAnswer ? new Promise<Response>(() => undefined) : stalledBody();
  };

const NO_SESSION_HANDLING = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

/** A client on the dead link; no session handling of its own unless `auth` says so. */
export const deadLinkClient = (
  link: DeadLink,
  timers: Timers,
  auth: SupabaseClientOptions<'public'>['auth'] = NO_SESSION_HANDLING,
  sent: number[] = [],
): ReturnType<typeof createClient> =>
  createClient('http://localhost:54321', 'anon-key', {
    auth,
    global: { fetch: withRequestTimeout(deadFetch(link, sent), timers) },
  });

export const hangingClient = (link: DeadLink = DEAD_LINK.NoAnswer): HangingClient => {
  const timers = manualTimers();
  const sent: number[] = [];
  const client = deadLinkClient(link, timers, NO_SESSION_HANDLING, sent);
  const gateway = requireSession(createSupabaseGateway(client), () =>
    Promise.resolve(FAKE_ACCESS_TOKEN),
  );
  return { gateway, timers, sent };
};
