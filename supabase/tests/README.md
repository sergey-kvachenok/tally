# Tests

`pnpm test` runs the tests here without a Supabase CLI or network.

- **Schema tests** replay every migration on an embedded PostgreSQL (PGlite,
  `../schema/replayed-database.ts`, which the generator of the row-change metadata uses too),
  one fresh database per test file, through the calls of `harness.ts`. What they prove and when
  they are added: `.claude/rules/supabase.md`, "Table shapes are generated", "The client's
  row-change metadata is generated from SQL" and "Tests".
- **The Supabase stand-ins** in `../schema/replayed-database.ts` (the `auth` schema with `auth.users` and
  `auth.uid()`, the roles `anon` and `authenticated`, and Supabase's default grants to them) are
  test-only. They let a missing revoke or policy fail a test, but they are not the hosted
  project's roles or defaults. Unverified by them: the hosted default privileges of the
  migration role, the attributes of the hosted roles (login, inheritance, RLS bypass), the
  ownership of tables, and how a request's JWT reaches `auth.uid()` (the stand-in reads only
  the `request.jwt.claim.sub` setting; Supabase also reads the JSON claims setting). These are
  checked on Supabase itself, locally after `supabase db reset` and on the hosted projects, by
  the runbook of `docs/setup.md`, "After the first deployment".
- **The security checks** (`../checks/*.sql`, their expected rows: `../schema/security-checks.ts`)
  run here in `security-checks.test.ts` and on the deployed project (`docs/setup.md`), so a query and
  its expected rows have one copy. `client-privileges.sql` lists every privilege the client roles hold
  on the objects of schema `public`, the schema the Data API exposes, later objects and grant options
  included; it does not audit schema `USAGE` or `CREATE`, other schemas, the `USAGE` of types and
  domains, or large objects.
- **The live check** (`../live/`, `pnpm db:live`) drives a real project with the commands and the
  answer rules of `write-path.ts` and the app's own client. Tested here: the choice of its target
  (`live-target.test.ts`), its record and what cleaning up removes (`live-run.test.ts`), what measures
  the request size (`size-probe.test.ts`) and what it prints of a failure (`check-error.test.ts`).
- **Races** are not proven here: a PGlite database has one session. They run on a real
  PostgreSQL through `pnpm db:races` (`../races/README.md`; the scenarios: `../races/races.sql`).
  PGlite does not enforce a statement timeout either.
- **The write path** (`apply-commands-*.test.ts`, `register-*.test.ts`) is driven as a client
  through `write-path.ts`: commands built by the production applier, answers read with the
  phone's own answer schema. A failure in the middle of a batch is injected by a test-only
  trigger.
- `catalog-seed.test.ts` checks the catalog source (`seed/catalog.json`) without a database;
  `catalog-load.test.ts` runs its loader (`seed/catalog-load.ts`) on the replayed migrations.

`stats-examples.json` holds historical examples of the deleted old schema's statistics: one
finished workout and the numbers the old views returned, worked out by hand. Each example names
the old rules it rests on and whether it still holds under the requirements; numbers derived from
the requirements text are candidates for the statistics step to confirm. Nothing reads it yet.

- **The phone against the SQL** (`phone-to-server.test.ts`, `phone-first-binding.test.ts`,
  `phone-refusal.test.ts`, `phone-catalog.test.ts`) runs the
  phone's own runtime (`apps/mobile/src/lib/runtime/create-runtime.ts`: dispatch, the SQLite outbox,
  the binding, the registration, the sync and the real supabase-js client) over node:sqlite against
  the replayed migrations (`phone.ts`). Only I/O is replaced: the session by an in-memory storage,
  and the network by test-only stand-ins (`server-stand-in.ts`). The one of the auth server knows
  the anonymous sign-up only: it adds a row to the replayed `auth.users` and answers with a session.
  The one of the Data API (`postgrest-stand-in.ts`) runs the named function as the caller its bearer
  token names, refuses anything but a POST to the exact path of a function the generated client
  module names with its arguments (`postgrest-stand-in.test.ts`), answers a read only in the forms
  the phone sends, and does not reproduce
  PostgREST's mapping of an error to an HTTP status (no phone test relies on it).
