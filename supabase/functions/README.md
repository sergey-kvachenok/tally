# Edge Functions

Thin routers over SQL functions; business rules live in `packages/shared`, invariants in
SQL. Planned: `delete_account` (S11), `voice_intent` (S14), `redeem_promo` (S10a). The
service-role key and the model key exist only here, never in the app. Deployed by CI
(`supabase functions deploy`) on merge to `develop` / `main`.

## Conventions

- One folder per function: `index.ts` is the Deno entry (env, client, `Deno.serve`) and
  stays a few lines; request → RPC → response logic lives in a Deno-free `handler.ts` that
  the Node workspace type-checks and `supabase/tests` exercise against PGlite; limits and
  error codes in `constants.ts`.
- Relative imports carry the `.ts` extension (Deno resolves files literally).
- Packages come through pinned `npm:` specifiers, the same version as the app
  (`npm:@supabase/supabase-js@2.120.0`). `deno-runtime.d.ts` declares the few Deno and package
  types `tsc` needs here; extend it when a function uses more of them.
- `_shared/` holds code several functions use (not deployed as a function). Every
  `Deno.serve` handler is wrapped in `withErrorReporting` (`_shared/with-error-reporting.ts`):
  a throw answers 500 `internal_error`; throws and every 5xx answer go to Sentry (project
  `tally-edge`, `_shared/sentry.ts`) when the function secret `SENTRY_DSN` is set, and nowhere
  without it. No user data or headers are sent.
- A function never decides on data: the user's JWT goes to SQL with the anon key, so
  `auth.uid()` and RLS apply. Errors are JSON `{ error, message? }`; nothing hangs.

## `apply_commands` (S2)

`POST /functions/v1/apply_commands` with the user's `Authorization: Bearer <access token>`.

Request: `{ "commands": [<command envelope>, ...] }` — at most `MAX_COMMANDS_PER_BATCH`
commands and `MAX_BODY_BYTES` (`apply_commands/constants.ts`). An envelope is the shared
command (`packages/shared/src/commands/envelope.ts`); on the row-change path it also carries
`changes` (migration 0051).

Answer 200 (from SQL `public.apply_commands`, last defined in migration 0032), in the order applied
(`clientTs`, then position):

```json
{
  "results": [
    { "commandId": "…", "result": "applied" },
    { "commandId": "…", "result": "refused", "refusalReason": "set_not_found" },
    { "commandId": "…", "result": "applied", "duplicate": true }
  ]
}
```

Errors: 400 `invalid_body`, 401 `missing_authorization`, 403 `forbidden` (signed out,
blocked or deleted account), 405 `method_not_allowed`, 413 `body_too_large` /
`too_many_commands`, 500 `internal_error` (the handler threw), 502 `rpc_failed` /
`config_missing`. The same RPC is callable directly
through PostgREST (`rpc('apply_commands', { p_commands })`) with the same answer.
