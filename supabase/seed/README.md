# Seed

`catalog.json` is the human-edited source of the exercise catalog. What an entry may hold is
`catalogSeedSchema` (`packages/shared/src/model/catalog-seed.ts`); `tests/catalog-seed.test.ts` checks
the file against it and against requirements 2.

- **Raise `catalogVersion` with every change of the content.**
- **A slug is permanent:** what a user records names a catalog exercise by it. A renamed exercise
  keeps its slug.
- To take an exercise out of the catalog, delete its entry.

There is no executable seed: the catalog tables and the SQL laid out from this file come with
the step that builds the catalog, and `config.toml` (`[db.seed]`) keeps `supabase db reset`
from loading a seed until then.
