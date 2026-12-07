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

declare module 'npm:@sentry/deno@11.23.0' {
  type CaptureContext = {
    level?: 'error' | 'warning' | 'info';
    tags?: Record<string, string>;
    extra?: Record<string, unknown>;
  };
  export function init(options: {
    dsn: string;
    defaultIntegrations?: false;
    dataCollection?: { userInfo?: boolean; httpHeaders?: boolean };
    tracesSampleRate?: number;
  }): void;
  export function setTag(key: string, value: string): void;
  export function captureException(error: unknown, context?: CaptureContext): string;
  export function captureMessage(message: string, context?: CaptureContext): string;
  export function flush(timeoutMs?: number): Promise<boolean>;
}
