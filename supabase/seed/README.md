# Seed

`catalog.json` is the human-edited source of the exercise catalog: 148 exercises with type,
equipment, one primary and several secondary muscles, and ru/en/pl names and synonyms
(`catalogSeedSchema` in `packages/shared` validates it). `pnpm seed:catalog` regenerates
`catalog.sql`: idempotent upserts keyed by UUID v5 of the slug; entries removed from the JSON
are retired, never deleted. Bump `catalogVersion` in the JSON when the content changes; a
phone pulls rows with a higher `catalog_version`.

`supabase db reset` loads `*.sql` here (`config.toml`, `[db.seed]`); on dev / prod apply
`catalog.sql` once per version with `psql` (or the SQL editor).
