# Decisions — deliberate twins

CLAUDE.md §1 forbids a second copy of a behaviour or a fact. This file is the only list of
copies that exist anyway. A twin not listed here is a defect; a new row needs the author's
approval first.

## Allowed (each with its reason and its owner)

| Twin                                                                                                          | Owner                                                | Why two copies                                                                                           | What keeps them in line                                                   |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| SQL check constraints and column types repeating Zod enums and limits                                         | Zod in `packages/shared/src/model`                   | A safety net for every writer; never stricter than Zod                                                   | `supabase/tests/constants.test.ts` (enum lists; incomplete, see the plan) |
| Last-write-wins merge on the phone (`mergeRowChange`) and in `apply_row_changes`                              | `mergeRowChange`                                     | Both sides merge rows while a second device exists; the rule stays one comparison of `client_ts`         | `supabase/tests/apply-row-changes.test.ts`                                |
| Writable tables of `apply_row_changes` (`cmd_row_change_tables()`) and `TABLE_NAME` minus `PHONE_ONLY_TABLES` | the SQL allowlist                                    | The server decides what a client may write; it never trusts the phone's list                             | `supabase/tests/constants.test.ts`                                        |
| Edge Function caps (`MAX_BODY_BYTES`, `MAX_COMMANDS_PER_BATCH`) and the shared / SQL caps they mirror         | shared `MAX_BATCH_BODY_BYTES`, SQL `cmd_max_batch()` | The Deno function cannot import the workspace; the Edge cap and the SQL cap guard different entry points | `apply-commands-function.test.ts`, `apply-commands-access.test.ts`        |
| Store point updates (`applyTouchedRows`) and the full projection (`project-model.ts`)                         | the full projection                                  | Hot-path latency; whether it pays is to be measured (plan, open points)                                  | the property test in `apps/mobile/src/lib/store/apply-touched.test.ts`    |

## Being removed (never copy or extend them; the task named deletes them)

Task names: the plan's work order ("Simplification decisions") and the next step "One owner of
table shapes" agreed with the author on 7 Dec 2026.

| Twin                                                                                                                                  | Owner after the task              | Deleted by                                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------- |
| Per-command SQL `apply_<kind>` / `cmd_*` and their parity and most convergence tests                                                  | shared appliers                   | plan work order item 2, step B (decision 3)           |
| Statistics in `packages/shared/src/stats` (e1RM, volume, rest overrun; `restOverrunSec` stored in set rows) and `stats-views.test.ts` | SQL                               | plan work order item 2 ("statistics server-only")     |
| Envelope weighing on the phone (`jsonbText`, `ENVELOPE_BUDGET_BYTES`) and in SQL (`cmd_max_envelope_bytes()`)                         | the phone                         | plan work order items 2–3 (client switch, decision 2) |
| Table shapes: Postgres DDL, SQLite DDL (`apps/mobile/src/lib/db/schema`), Zod row schemas; SQLite copies of tables nothing reads      | Zod; SQLite DDL generated from it | "One owner of table shapes"                           |
| Settings defaults in SQL column defaults and TS constants                                                                             | the phone                         | "One owner of table shapes"                           |
| Text limits in Zod and SQL that differ (an own exercise's name 60 / 80)                                                               | Zod, 60 everywhere                | "One owner of table shapes"                           |
| Constants nothing reads that mirror SQL (`TRASH_RETENTION_DAYS`, `WORKOUT_AUTO_FINISH_HOURS`, `BODY_WEIGHT_WINDOW_DAYS`, …)           | SQL                               | "One owner of table shapes"                           |
| Card and set order comparator in `db/sqlite-read-model.ts`, `store/normalized.ts`, `testing/memory-model.ts`                          | not decided                       | not scheduled                                         |
