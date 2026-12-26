# The exercise catalog

`catalog.json` is the human-edited source of the exercise catalog. What an entry may hold is
`catalogSeedSchema` (`../model/catalog-seed.ts`); `catalog.test.ts` checks the file against it and
against requirements 2. What a change of a released entry may do, and why:
`docs/knowledge-map/decisions/data-model.md`, "The catalog's source owns retirement" and "A published
catalog entry keeps its type and its cardio fields". To edit it:

- **Raise `catalogVersion` with every change of the content:** a phone stores the catalog only when it
  is newer than its own (`docs/knowledge-map/decisions/local-data.md`, "The catalog").
- **Keep the slug,** of a renamed exercise too: what a user records names a catalog exercise by it.
- **To take an exercise out,** add `"isRetired": true` to its entry and leave the rest.
- **Record the release:** `pnpm catalog:release` writes `released-catalog.generated.json`, which goes
  into the same pull request, and is run again after every further edit in it. What it refuses:
  `release.ts`. `pnpm test` fails while the source and the record differ.
