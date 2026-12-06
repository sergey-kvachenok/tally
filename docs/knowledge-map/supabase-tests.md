# supabase-tests — `supabase/tests` and `supabase/seed`

Schema tests run on an embedded Postgres (PGlite) in `pnpm test`; pgTAP on a local Supabase
arrives when the CLI is available in CI. The seed is generated from JSON.

| Symbol                                                                     | File                | Purpose                                                                   | Notes                                  |
| -------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| `SchemaDb`                                                                 | `tests/harness.ts`  | PGlite with auth stubs; applies all migrations; `admin()` / `as(userId)`  | `as` sets role authenticated + jwt sub |
| `migrationFiles` / `MIGRATIONS_DIR` / `SEED_DIR`                           | `tests/harness.ts`  | Migration list in file order; folder paths                                |                                        |
| `id` / `USER_A` / `USER_B` / `DEVICE_A` / `T0`                             | `tests/fixtures.ts` | Deterministic ids and clock for fixtures                                  | never random                           |
| `insertExercise` / `insertWorkout` / `insertWorkoutExercise` / `insertSet` | `tests/fixtures.ts` | Row factories for workout fixtures                                        |                                        |
| `catalog.json`                                                             | `seed/catalog.json` | Source of the exercise catalog (148 entries, ru/en/pl, synonyms, muscles) | validated by catalogSeedSchema         |
| `catalog.sql`                                                              | `seed/catalog.sql`  | Generated idempotent seed (`pnpm seed:catalog`); loaded by `db reset`     | never edit by hand                     |
