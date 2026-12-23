---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/lib/store/**'
  - 'apps/mobile/src/lib/db/**'
  - 'apps/mobile/src/lib/sync/**'
---

# State model invariants (Zustand + SQLite + command outbox)

- **`dispatch(command)`** validates with Zod, takes new ids from the injected allocator
  (`newId`: the command id and the ids its payload builder asks for), applies the command to
  SQLite and the store, pushes it to the outbox with the row changes its applier wrote (unless
  local, or no row changed: `decisions/offline.md`, "Queue"), wakes the sync
  (`decisions/offline.md`, "When the phone syncs") and shows its toast.
  Who must call it, and the Undo rule: CLAUDE.md, "Invariants"; the system writers:
  `decisions/offline.md`.
- **Writes at gesture frequency, never input-event frequency.** Stepper taps, drag positions
  and typing are UI state; one command per completed gesture.
- **The outbox is sent in the server's apply order** (`decisions/offline.md`, "Send order"), in
  batches to `apply_commands` (`decisions/offline.md`, "Server dispatcher"); confirmed commands
  are removed. What each server answer does to the queue, the refusal, the user's
  decision about it and what counts as unsent: `decisions/offline.md`; what erases the phone:
  CLAUDE.md, "Invariants". The pending count is counted up by dispatch, not queried per
  command.
- **Last write wins** through `mergeRowChange` (`decisions/data-model.md`).
- **Local table shapes are generated** from their Zod row schemas (`decisions/data-model.md`,
  "Table shapes have one owner"; the storage mapper and the stored row schemas of the
  command-written tables and of the catalog: `packages/shared/src/model/table-shape`; the tables and indexes the
  phone keeps: `apps/mobile/src/lib/db/schema/local-tables.ts`, `local.ts`). A shape change
  edits the row schema and runs the generators through their package script (the root
  `package.json`): `scripts/generate-local-schema.mjs` writes migration 1, never written by hand,
  after the server's generators (`.claude/rules/supabase.md`), since the phone's keys come from
  the generated row-change metadata.
  `pnpm test` fails when the committed migration differs from what the row schemas render, and
  when the replayed migrations give other tables, columns or indexes than the declared ones;
  the SQLite types are checked by literal examples. Until the first install the generator
  rewrites migration 1 (`.claude/rules/supabase.md`, "Migrations"); how the forward migration
  of a later change is generated is decided before that change.
- **Ephemeral state** (the expanded set, a collapsed stack, an open sheet) never enters the
  persistent store and is never a command. The current timer is not ephemeral: it is a
  persisted phone-only record (`decisions/workout-screen.md`).
- **Derived numbers are never persisted** on the phone (what it keeps: `decisions/offline.md`).
- **Stable selector identity:** selectors return referentially stable results for unchanged
  inputs; no inline object/array/lambda props on hot-path components.
- **Normalized store, point updates for commands.** Entities by id plus ordered id lists.
  dispatch applies its `RowChange[]` through `applyTouchedRows`: only the slices of the tables
  the command touched are read back, one statement per table. The full projection
  (`projectInto`) runs on start, after a rolled-back gesture and when the phone's rows change
  their owner (`decisions/account.md`, "The account appears with the network"); a write that
  comes from no command (a discard of a refused change and its undo, a pull once it is built:
  `decisions/offline.md`) runs it too; the store does not hold the catalog, so its writes project
  nothing. No command re-reads more than it changed.
- **No N+1.** Several rows of one table for one operation are read and written by one
  statement (`IN (…)` in chunks of `SQL_LIST_CHUNK`, multi-row upserts, JOINs); a command's
  appliers read each row once (`readThrough`).
- **No history queries on the hot path.** The gestures of a running workout must read no
  history: the step that builds the workout reads last time's sets for all its exercises in
  one statement, keeps them per workout and exercise, and reads them again when a history row
  or the running workout changes. Caches and queues are bounded.
- **One gesture = one transaction, one store notification, one toast** (`GestureRunner`). All
  or nothing: a throw rolls back SQLite, re-projects the store and restores the toast. A
  group (`dispatchGroup`) and an Undo run in one savepoint; a refusal or a missing inverse
  rolls it back with an error, never compensating commands in the outbox. On the server a
  group's commands are ordered so any prefix is valid.
- **Subscriptions by slice.** Components read through `useAppStore` with a selector of their own
  slice that returns a stored value or a primitive (several values: several calls); never the
  whole store or a whole collection, never a selector that builds a new object (lint catches an
  inline object selector: `eslint.config.mjs`).
- **Proof proportional to the change.** A command whose statements can grow with the number
  of rows, or that runs on the workout hot path, gets a query-count case (`countingDb`: the
  statements per operation under a ceiling tight enough that a loop over rows breaks it).
  Offline, restart and local-migration
  scenarios are tested where the change touches that path.
- **Convergence and idempotency are proved once, not per command,** with the server write
  path: a few tests show that a queue replayed on the server ends in the phone's rows, and
  that a repeated `commandId` changes nothing. A new command adds no convergence or parity
  case.
