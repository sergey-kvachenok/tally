# Seed

`catalog.json` is the human-edited source of the exercise catalog. What an entry may hold is
`catalogSeedSchema` (`packages/shared/src/model/catalog-seed.ts`); `tests/catalog-seed.test.ts` checks
the file against it and against requirements 2.

- **Raise `catalogVersion` with every change of the content.** Phones ask only for what is newer than
  their own version, so a change without it is refused by the load.
- **A slug is permanent:** what a user records names a catalog exercise by it. A renamed exercise
  keeps its slug.
- **A published entry keeps its type and its cardio fields**, and the load refuses others; why and
  what to do instead: `docs/knowledge-map/decisions/data-model.md`, "Entities".
- To take an exercise out of the catalog, add `"isRetired": true` to its entry and leave the rest:
  the entry is never deleted (`docs/knowledge-map/decisions/data-model.md`, "Entities"), and the
  load refuses a file without it.

`pnpm db:catalog` loads it into a database (`catalog-load.ts`: what it writes, stamps and refuses;
the connection: `docs/setup.md`, "After the first deployment"). `deploy-dev` runs it on every
deployment, after the migrations and before the app update. `deploy-prod` does not yet. On a local stack
it is run by hand after `supabase db reset`, which loads no seed (`config.toml`, `[db.seed]`).
