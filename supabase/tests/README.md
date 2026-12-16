# Schema tests

`vitest` boots an embedded Postgres (PGlite) per file, stubs the `auth` schema and roles,
applies every migration in order (`harness.ts`) and checks the migrations: numbered
consecutively, RLS on every public table. `catalog-seed.test.ts` validates the catalog source
(`seed/catalog.json`) without a database. `pnpm test` runs them without a Supabase CLI or
network, and passes when the package has no test file. pgTAP on a local Supabase is added in
CI when the CLI is available.

`stats-examples.json` holds historical examples of the deleted old schema's statistics: one
finished workout and the numbers the old views returned, worked out by hand. Each example names
the old rules it rests on and whether it still holds under the requirements; numbers derived from
the requirements text are candidates for the statistics step to confirm. Nothing reads it yet.
