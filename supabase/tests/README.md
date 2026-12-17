# Tests

`pnpm test` runs the tests here without a Supabase CLI or network.

- **Schema tests** replay every migration on an embedded PostgreSQL (PGlite, `harness.ts`), one
  fresh database per test file. What they prove and when they are added:
  `.claude/rules/supabase.md`, "Table shapes are generated" and "Tests".
- **The Supabase stand-ins** in `harness.ts` (the `auth` schema with `auth.users` and
  `auth.uid()`, the roles `anon` and `authenticated`, and Supabase's default grants to them) are
  test-only. They let a missing revoke or policy fail a test, but they are not the hosted
  project's roles or defaults: the default privileges of the migration role, the client write
  grants and the ownership of tables are checked on Supabase itself, locally after
  `supabase db reset` and on the hosted projects (`docs/setup.md`, "After the first deployment").
- `catalog-seed.test.ts` validates the catalog source (`seed/catalog.json`) without a database.

`stats-examples.json` holds historical examples of the deleted old schema's statistics: one
finished workout and the numbers the old views returned, worked out by hand. Each example names
the old rules it rests on and whether it still holds under the requirements; numbers derived from
the requirements text are candidates for the statistics step to confirm. Nothing reads it yet.
