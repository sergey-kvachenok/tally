---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/lib/store/**'
  - 'apps/mobile/src/lib/db/**'
  - 'apps/mobile/src/lib/runtime/**'
---

# State model invariants (Zustand + SQLite)

- **`dispatch(command)`** validates with Zod, takes new ids from the injected allocator (`newId`),
  applies the command to SQLite and the store in one transaction and shows its toast. A command that
  changed no row succeeds and ends there. Who must call it, and the Undo rule: CLAUDE.md,
  "Invariants"; the system writers: `decisions/local-data.md`.
- **Writes at gesture frequency, never input-event frequency.** Stepper taps, drag positions
  and typing are UI state; one command per completed gesture.
- **Local table shapes are generated** from their Zod row schemas (`decisions/data-model.md`, "Table
  shapes have one owner"; the storage mapper and the stored row schemas:
  `packages/shared/src/model/table-shape`; the tables and indexes the phone keeps:
  `apps/mobile/src/lib/db/schema/local-tables.ts`). A shape change edits the row schema
  and runs the generator through its package script (the root `package.json`):
  `scripts/generate-local-schema.mjs` writes migration 1, never written by hand. `pnpm test` fails
  when the committed migration differs from what the row schemas render, and when the replayed
  migrations give other tables, columns or indexes than the declared ones; the SQLite types are
  checked by literal examples. How the forward migration of a change after the first install is
  generated is decided before that change. Before the code of a schema change:
  `decisions/data-model.md`, "Before every change of the schema".
- **What the database refuses is proven past the commands:** for what a change adds, a test writes a
  wrong value, a dangling reference and a duplicate straight into SQLite
  (`apps/mobile/src/lib/db/refused-writes.test.ts`).
- **A database is opened by one function** (`openDatabase`, `apps/mobile/src/lib/db/open-database.ts`),
  those of the tests too: `decisions/local-data.md`, "Opening".
- **Ephemeral state** (the expanded set, a collapsed stack, an open sheet) never enters the
  persistent store and is never a command. The current timer is not ephemeral: it is a
  persisted phone-only record (`decisions/workout-screen.md`).
- **Derived numbers are never persisted** (`decisions/data-model.md`, "Statistics").
- **Stable selector identity:** selectors return referentially stable results for unchanged
  inputs; no inline object/array/lambda props on hot-path components.
- **Normalized store, point updates for commands.** Entities by id plus ordered id lists. dispatch
  applies its `RowChange[]` through `applyTouchedRows`: only the slices of the tables the command
  touched are read back, one statement per table. The full projection (`projectInto`) runs on start,
  after a point update that failed and after a write that comes from no command (a restore,
  «Вернуть как было», an erase: `decisions/backup-file.md`); the store does not hold the catalog, so
  its writes project nothing. No command re-reads more than it changed, but for one that writes a workout
  itself (its start, its end, their «Отменить»): it reads the running workout whole.
- **The store holds the running workout, never the history.** It would grow with every finished one
  (`workout-slices.ts`). A screen of the history reads its own rows when it opens.
- **No N+1.** Several rows of one table for one operation are read and written by one
  statement (`IN (…)` in chunks of `SQL_LIST_CHUNK`, multi-row upserts, JOINs); a command's
  appliers read each row once (`readThrough`).
- **No history queries on the hot path.** The entry of an exercise into a workout reads its last and
  its best time in one statement (a start: of all its exercises together); every later gesture of
  the running workout reads no history. After a start of the app the history is read once for each
  exercise, as its card first opens. What was read is kept per workout and exercise
  (`readPastTimes`, `src/lib/store/history-reader.ts`) and read again when a history row changes: a write of
  a workout row and one that comes from no command forget it (`store-writes.ts`), so does a gesture that
  rolls back (`gesture.ts`), and so must a command that edits a finished workout (step 12). An exercise that is only being created is not asked about. Caches
  and queues are bounded.
- **One gesture = one transaction**, one store notification, one toast (`GestureRunner`). All or
  nothing, and the outcomes stay apart. A throw rolls SQLite back and brings the store and the toast
  back as they were, also that of a gesture inside another one that goes on. Once a gesture is
  written, what a screen throws when it hears of it is reported and the answer stays. A refused
  command of a group (`dispatchGroup`) and a refused "Undo" roll back too, and a toast says that it
  failed. A command that was written and could not be shown is reported and answered as applied, and
  the whole store is read again; if that fails too, no command is taken until the next start, since
  it would be made from the older rows of the screen. A command that threw inside a group or by
  itself is answered as failed and said, like a refused one, and so is a group whose transaction
  could not end (a reference to nothing is found only then); inside an "Undo" it leaves the toast,
  to be tapped again. Where SQLite itself rolled everything back (a full disk), or a level could not
  be taken back, nothing of that transaction is written (`withTransactions`).
- **A group without an inverse is atomic too** (from step 5a: an exercise created and added). The
  caller says that the gesture has no "Undo"; only then a missing inverse aborts nothing.
- **Subscriptions by slice.** Components read through `useAppStore` with a selector of their own
  slice that returns a stored value or a primitive (several values: several calls); never the
  whole store or a whole collection, never a selector that builds a new object (lint catches an
  inline object selector: `eslint.config.mjs`).
- **Proof proportional to the change.** A command whose statements can grow with the number of rows,
  or that runs on the workout hot path, gets a query-count case (`countingDb`: the statements per
  operation under a ceiling tight enough that a loop over rows breaks it). Restart and migration
  scenarios are tested where the change touches that path.
