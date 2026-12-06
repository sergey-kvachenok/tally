// The Deno runtime pieces the Edge Functions use, declared for `tsc` in this Node workspace.
// Deno never loads this file; at deploy time the real runtime and npm: package types apply.

declare namespace Deno {
  const env: { get(key: string): string | undefined };
  function serve(handler: (request: Request) => Response | Promise<Response>): unknown;
}

declare module 'npm:@supabase/supabase-js@2.120.0' {
  type RpcResult = {
    data: unknown;
    error: { message: string; code?: string } | null;
  };
  type ClientOptions = {
    global?: { headers?: Record<string, string> };
    auth?: { persistSession?: boolean; autoRefreshToken?: boolean };
  };
  export function createClient(
    url: string,
    key: string,
    options?: ClientOptions,
  ): { rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult> };
}
