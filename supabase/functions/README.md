# Edge Functions

Thin routers over SQL functions; business rules live in `packages/shared`, invariants in
SQL. The service-role key and the model key exist only here, never in the app. There is no
function at present: the conventions below apply to the first one. Deployment: the deploy
workflows (`.github/workflows/deploy-dev.yml`, `deploy-prod.yml`),
`docs/knowledge-map/decisions/platform.md`, "Branches", and the rows of steps 2g and 21a in
`docs/acceptance.md` that gate the first dev and prod deployment.

## Conventions

- One folder per function: `index.ts` is the Deno entry (env, client, `Deno.serve`) and
  stays a few lines; request → RPC → response logic lives in a Deno-free `handler.ts` that
  the Node workspace type-checks and `supabase/tests` exercise against the schema test database;
  limits and error codes in `constants.ts`.
- Relative imports carry the `.ts` extension (Deno resolves files literally).
- Packages come through pinned `npm:` specifiers, at the version the app pins
  (`apps/mobile/package.json`). The first function adds one declaration file here for the few
  Deno and package types `tsc` needs; later functions extend it.
- `_shared/` is for code several functions use (not deployed as a function). Every
  `Deno.serve` handler is wrapped in one shared error reporter: a throw answers 500
  `internal_error`; throws and every 5xx answer go to Sentry (project `tally-edge`) when the
  function secret `SENTRY_DSN` is set, and nowhere without it. No user data or headers are
  sent.
- A function never decides on data: the user's JWT goes to SQL with the anon key, so
  `auth.uid()` and RLS apply. Errors are JSON `{ error, message? }`; nothing hangs.
