# Tests

`pnpm test` runs the tests here without a Supabase CLI or network, and passes when the package
has no test file. There is no migration yet, so there is no schema test: the step that adds the
first migration brings back an embedded Postgres (PGlite) that applies every migration in order.
`catalog-seed.test.ts` validates the catalog source (`seed/catalog.json`) without a database.

`stats-examples.json` holds historical examples of the deleted old schema's statistics: one
finished workout and the numbers the old views returned, worked out by hand. Each example names
the old rules it rests on and whether it still holds under the requirements; numbers derived from
the requirements text are candidates for the statistics step to confirm. Nothing reads it yet.
