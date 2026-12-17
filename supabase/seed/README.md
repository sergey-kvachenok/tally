# Seed

`catalog.json` is the human-edited source of the exercise catalog: 148 exercises with type,
equipment, one primary and several secondary muscles, and ru/en/pl names and synonyms
(`catalogSeedSchema` in `packages/shared` validates it; `tests/catalog-seed.test.ts` runs the
check). Bump `catalogVersion` in the JSON when the content changes.

There is no executable seed: the catalog tables and the SQL laid out from this file come with
the step that builds the catalog, and `config.toml` (`[db.seed]`) keeps `supabase db reset`
from loading a seed until then.
