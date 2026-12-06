// Edge Function apply_commands: the phone's outbox posts { commands: [...] } here. A thin
// router over SQL public.apply_commands (0020): the client is built with the anon key and the
// caller's own Authorization header, so auth.uid() and RLS decide; no service role here.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

import { FUNCTION_ERROR, HTTP_STATUS } from './constants.ts';
import { type ApplyRpc, errorResponse, handleApplyCommands } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
const RPC_NAME = 'apply_commands';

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

Deno.serve((request) =>
  SUPABASE_URL === undefined || SUPABASE_ANON_KEY === undefined
    ? errorResponse(HTTP_STATUS.BadGateway, FUNCTION_ERROR.ConfigMissing)
    : handleApplyCommands(request, rpcWith(SUPABASE_URL, SUPABASE_ANON_KEY)),
);
