# Schema tests

`vitest` boots an embedded Postgres (PGlite) per file, stubs the `auth` schema and roles,
applies every migration in order and runs: migrations from scratch, RLS (owner, stranger,
blocked), check constraints vs `packages/shared` constants, statistics views vs the shared
formulas, entitlement and admin views, the catalog seed. `pnpm test` runs them without a
Supabase CLI or network. pgTAP on a local Supabase is added in CI when the CLI is available.
