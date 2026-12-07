// Edge Function apply_commands: the phone's outbox posts { commands: [...] } here. A thin
// router over SQL public.apply_commands (0020): the client is built with the anon key and the
// caller's own Authorization header, so auth.uid() and RLS decide; no service role here.
// Throws and 5xx answers go to Sentry when the SENTRY_DSN secret is set.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

import { startSentry } from '../_shared/sentry.ts';
import { withErrorReporting } from '../_shared/with-error-reporting.ts';
import { FUNCTION_ERROR, HTTP_STATUS } from './constants.ts';
import { type ApplyRpc, errorResponse, handleApplyCommands } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
const RPC_NAME = 'apply_commands';
const reportFailure = startSentry(Deno.env.get('SENTRY_DSN'), RPC_NAME);

const rpcWith =
  (url: string, anonKey: string): ApplyRpc =>
  async (authorization, commands) => {
    const client = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.rpc(RPC_NAME, { p_commands: commands });
    return { data, error };
  };

const handle = (request: Request): Promise<Response> =>
  SUPABASE_URL === undefined || SUPABASE_ANON_KEY === undefined
    ? Promise.resolve(errorResponse(HTTP_STATUS.BadGateway, FUNCTION_ERROR.ConfigMissing))
    : handleApplyCommands(request, rpcWith(SUPABASE_URL, SUPABASE_ANON_KEY));

Deno.serve(withErrorReporting(handle, reportFailure));
