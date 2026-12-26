# Decisions — deliberate twins

CLAUDE.md, "One source of truth", forbids a second copy of a behaviour or a fact. The two
tables below have different authority.

- **Allowed** rows are the only approved exceptions, limited to the named behaviour and
  sites. A new row needs the author's approval. A cross-runtime behaviour twin is proven by an
  independent corpus of expected outcomes (or a single source the copies are generated from),
  never by a test that compares one copy with the other. The one approved comparison is the
  point-update row below.
- **Removal** rows record existing debt. They authorize no new copy and no extension of the
  listed ones. A row closes only when the duplicate is gone; a parity test never closes it. If
  two implementations must stay after all, that needs an approved Allowed row.

Duplication found and not listed is a defect all the same.

## Allowed

| Behaviour and sites                                                                                                                                 | What stays twice                                                                                                                                        | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Review trigger                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Row-local scalar domains: Zod schemas (`packages/shared/src/model`) and the checks and column types of the phone's tables                           | The two enforcement points only. Range, scale, enum membership and length come from the Zod schema                                                      | Generation from that source (`storageOf`, `scalar-domain.ts` and `row-rules.ts` in `packages/shared/src/model/table-shape`); a write past the commands is refused (standing proof 4). Status: the types and the checks are generated (`apps/mobile/src/lib/db/schema/check-sql.ts`)                                                                                                                                                                                                                                        | The next change to a domain                                       |
| **Store projection**, two TS execution paths: point updates (`applyTouchedRows`) and the full projection (`projectInto`), both in `store-writes.ts` | Which rows are read again. Shared: `reuseRow`, `patchRows` and the slices of the exercises and the workouts (`exercise-slices.ts`, `workout-slices.ts`) | Approved comparison, for this optimization only: the full projection is the reference and a property test checks that normalized point updates match the full projection across generated gesture sequences. It does not prove the projection semantics both paths share. Status: the property tests run over the exercises, their groups and the settings (`apps/mobile/src/lib/store/exercise-slices.test.ts`) and over a workout with its cards and sets (`workout-slices.test.ts` and `workout-end.test.ts` beside it) | The measurement of step 12a, or the next change to the projection |

## Removal

| Duplicate (sites)                                                                               | Single owner when it closes | Closes with                                                                                         |
| ----------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| The update channel: `channel` of the profiles in `apps/mobile/eas.json`, beside their `APP_ENV` | `APP_ENV`                   | The next change of the build profiles (`eas.json` is static: it cannot take one value from another) |
