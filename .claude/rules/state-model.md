---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/lib/store/**'
  - 'apps/mobile/src/lib/db/**'
  - 'apps/mobile/src/lib/runtime/**'
---

# State model invariants (Zustand + SQLite)

Still in the code: the sync and the queue of commands until step 3a, the owner and the clocks of the
rows until step 3b. Nothing of it is extended.

- **`dispatch(command)`** validates with Zod, takes new ids from the injected allocator (`newId`),
  applies the command to SQLite and the store in one transaction and shows its toast. A command that
  changed no row succeeds and ends there. Who must call it, and the Undo rule: CLAUDE.md,
  "Invariants"; the system writers: `decisions/local-data.md`.
- **Writes at gesture frequency, never input-event frequency.** Stepper taps, drag positions
  and typing are UI state; one command per completed gesture.
- **Local table shapes are generated** from their Zod row schemas (`decisions/data-model.md`, "Table
  shapes have one owner"; the storage mapper and the stored row schemas:
  `packages/shared/src/model/table-shape`; the tables and indexes the phone keeps:
  `apps/mobile/src/lib/db/schema/local-tables.ts`, `local.ts`). A shape change edits the row schema
  and runs the generator through its package script (the root `package.json`):
  `scripts/generate-local-schema.mjs` writes migration 1, never written by hand. `pnpm test` fails
  when the committed migration differs from what the row schemas render, and when the replayed
  migrations give other tables, columns or indexes than the declared ones; the SQLite types are
  checked by literal examples. How the forward migration of a change after the first install is
  generated is decided before that change. Before the code of a schema change:
  `decisions/data-model.md`, "Before every change of the schema".
- **What the database refuses is proven past the commands** (from step 3b): for what a change adds,
  a test writes a wrong value, a dangling reference and a duplicate straight into SQLite.
- **Ephemeral state** (the expanded set, a collapsed stack, an open sheet) never enters the
  persistent store and is never a command. The current timer is not ephemeral: it is a
  persisted phone-only record (`decisions/workout-screen.md`).
- **Derived numbers are never persisted** (`decisions/data-model.md`, "Statistics").
- **Stable selector identity:** selectors return referentially stable results for unchanged
  inputs; no inline object/array/lambda props on hot-path components.
- **Normalized store, point updates for commands.** Entities by id plus ordered id lists. dispatch
  applies its `RowChange[]` through `applyTouchedRows`: only the slices of the tables the command
  touched are read back, one statement per table. The full projection (`projectInto`) runs on start,
  after a rolled-back gesture and after a write that comes from no command (a restore,
  «Вернуть как было», an erase: `decisions/backup-file.md`); the store does not hold the catalog, so
  its writes project nothing. No command re-reads more than it changed.
- **No N+1.** Several rows of one table for one operation are read and written by one
  statement (`IN (…)` in chunks of `SQL_LIST_CHUNK`, multi-row upserts, JOINs); a command's
  appliers read each row once (`readThrough`).
- **No history queries on the hot path.** The gestures of a running workout must read no
  history: the step that builds the workout reads last time's sets for all its exercises in
  one statement, keeps them per workout and exercise, and reads them again when a history row
  or the running workout changes. Caches and queues are bounded.
- **One gesture = one transaction, one store notification, one toast** (`GestureRunner`). All or
  nothing: a throw rolls back SQLite, re-projects the store and restores the toast. A group
  (`dispatchGroup`) and an Undo run in one savepoint; a refusal or a missing inverse rolls it back
  with an error.
- **Subscriptions by slice.** Components read through `useAppStore` with a selector of their own
  slice that returns a stored value or a primitive (several values: several calls); never the
  whole store or a whole collection, never a selector that builds a new object (lint catches an
  inline object selector: `eslint.config.mjs`).
- **Proof proportional to the change.** A command whose statements can grow with the number of rows,
  or that runs on the workout hot path, gets a query-count case (`countingDb`: the statements per
  operation under a ceiling tight enough that a loop over rows breaks it). Restart and migration
  scenarios are tested where the change touches that path.
