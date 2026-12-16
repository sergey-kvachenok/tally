# Schema tests

`vitest` boots an embedded Postgres (PGlite) per file, stubs the `auth` schema and roles,
applies every migration in order (`harness.ts`) and checks the migrations: numbered
consecutively, RLS on every public table. `catalog-seed.test.ts` validates the catalog source
(`seed/catalog.json`) without a database. `pnpm test` runs them without a Supabase CLI or
network, and passes when the package has no test file. pgTAP on a local Supabase is added in
CI when the CLI is available.

`stats-examples.json` holds independent examples of server statistics (one finished workout and
the numbers expected from it, worked out by hand, not computed by any implementation) for the
step that builds statistics in SQL; nothing reads it yet.
