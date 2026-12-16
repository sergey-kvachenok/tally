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
  (`npm:@supabase/supabase-js@2.120.0`). One declaration file here declares the few Deno and
  package types `tsc` needs; extend it when a function uses more of them.
- `_shared/` holds code several functions use (not deployed as a function). Every
  `Deno.serve` handler is wrapped in one shared error reporter: a throw answers 500
  `internal_error`; throws and every 5xx answer go to Sentry (project `tally-edge`) when the
  function secret `SENTRY_DSN` is set, and nowhere without it. No user data or headers are
  sent.
- A function never decides on data: the user's JWT goes to SQL with the anon key, so
  `auth.uid()` and RLS apply. Errors are JSON `{ error, message? }`; nothing hangs.
