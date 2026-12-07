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
  SQLite and the store, pushes it to the outbox and shows the "Undo" toast with the inverse.
  Who must call it: CLAUDE.md, "Invariants"; the system writers: `decisions/offline.md`.
- **Writes at gesture frequency, never input-event frequency.** Stepper taps, drag positions
  and typing are UI state; one command per completed gesture.
- **Local commands** (`local: true` in `COMMAND_SPECS`) pass through `dispatch` and never
  enter the outbox (`decisions/commands.md`).
- **The outbox is ordered by `clientTs`**, sent in batches to `apply_commands`; confirmed
  commands are removed. A server error keeps the command in place and the queue retries in
  order; a rule refusal quarantines it (kept, marked, its rows untouched, not pending) until
  the user taps "Retry" or "Discard" (`classifyOutcome`, decisions/offline.md). The phone
  never deletes user data on a server answer alone. Telemetry kinds (vocabulary flag
  `telemetry`, the one owner; the envelope's `priority: low` is derived from it) go after
  normal ones and never keep the offline indicator on.
- **Last write wins** through `mergeRowChange` (`decisions/data-model.md`).
- **Ephemeral state** (expanded card, accordion, rest countdown derived from `doneAt + restSec`)
  never enters the persistent store and is never a command.
- **Derived numbers are never persisted** on the phone beyond cached snapshots of server
  views, which are marked as cache and refreshed online (`restOverrunSec` in set rows is the
  one violation left: `decisions/deliberate-twins.md`).
- **Stable selector identity:** selectors return referentially stable results for unchanged
  inputs; no inline object/array/lambda props on hot-path components.
- **Normalized store, point updates for commands.** Entities by id plus ordered id lists.
  dispatch applies its `RowChange[]` through `applyTouchedRows` (cards before sets, one
  statement per table). Sync (pull, Realtime, a discard) still runs the full projection with
  `history: true`. A property test
  (`features/workout/actions/point-update.property.test.ts`) holds point update = full
  projection after every step (`decisions/deliberate-twins.md`). No command re-reads more than it changed.
- **No N+1.** Several rows of one table for one operation are read and written by one
  statement (`IN (…)` in chunks of `SQL_LIST_CHUNK`, multi-row upserts, JOINs); a command's
  appliers read each row once (`readThrough`).
- **No history queries on the hot path.** SetDraft, LogSet, EditSet, ActivateRow and taps
  read no history; last time's sets are read for all card exercises in one statement, cached
  per workout and exercise (with the ids merged into it), and re-read when a history row,
  an alias or the active workout changes. Caches and queues are bounded.
- **One gesture = one transaction, one store notification, one toast** (`GestureRunner`). All
  or nothing: a throw rolls back SQLite, re-projects the store and restores the toast. A
  group (`dispatchGroup`) and an Undo run in one savepoint; a refusal or a missing inverse
  rolls it back with an error, never compensating commands in the outbox. On the server a
  group's commands are ordered so any prefix is valid.
- **Telemetry never wakes the screen.** Taps are buffered in memory and written in one
  transaction (`UI_EVENT_BUFFER`, or going to the background); telemetry kinds touch no
  store. The pending count is counted up by dispatch, not queried per command.
- **Subscriptions by slice.** Components read through `useAppStore` / `useAppStoreShallow`
  with a selector of their own slice; never the whole store or a whole collection, never a
  selector that builds a new object without equality (lint catches the patterns in
  `eslint.config.mjs`).
- **Proof proportional to the change.** A command whose statements can grow with the number
  of rows, or that runs on the workout hot path, gets a query-count case (`countingDb`: the
  total statements per operation under a ceiling tight enough that a loop over cards or sets
  breaks it; zero history reads on the hot path). Offline, restart and local-migration
  scenarios are tested where the change touches that path.
- **Convergence and idempotency are proved once, not per command:** a few tests show that a
  queue replayed on the server ends in the phone's rows, and that a repeated `commandId`
  changes nothing. A new command adds no convergence or parity case.
