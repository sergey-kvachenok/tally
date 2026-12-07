# supabase-functions — `supabase/functions`

Edge Functions: thin routers over SQL functions (conventions in `functions/README.md`).
`index.ts` is the Deno entry; the testable logic is a Deno-free `handler.ts`.

| Symbol                                                                         | File                                    | Purpose                                                                                   | Notes                           |
| ------------------------------------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------- |
| `handleApplyCommands` / `ApplyRpc` / `errorResponse`                           | `functions/apply_commands/handler.ts`   | POST { commands } → SQL apply_commands with the caller's JWT; error-shaped JSON otherwise | 403 on SQLSTATE 42501           |
| `MAX_COMMANDS_PER_BATCH` / `MAX_BODY_BYTES` / `FUNCTION_ERROR` / `HTTP_STATUS` | `functions/apply_commands/constants.ts` | Batch and body caps (body = shared MAX_BATCH_BODY_BYTES), error codes                     | batch cap = SQL cmd_max_batch() |
| `apply_commands` (Edge Function)                                               | `functions/apply_commands/index.ts`     | Deno entry: anon-key supabase-js client with the request's Authorization, Deno.serve      | no service role                 |
| `Deno` / `npm:@supabase/supabase-js@2.120.0` (types)                           | `functions/deno-runtime.d.ts`           | Declarations of the Deno runtime pieces for `tsc` in the Node workspace                   | Deno never loads it             |
