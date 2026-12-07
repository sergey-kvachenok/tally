---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/lib/store/**'
  - 'apps/mobile/src/lib/db/**'
  - 'apps/mobile/src/lib/sync/**'
---

# State model invariants (Zustand + SQLite + command outbox)

- **`dispatch(command)` is the single mutation point.** It validates with Zod, creates the
  `commandId` (the only place UUIDs are made), applies the command to the local store and
  SQLite, pushes it to the outbox and shows the "Undo" toast with the inverse. Direct writes to
  the store or the database outside `dispatch` are forbidden.
- **Writes at gesture frequency, never input-event frequency.** Stepper taps, drag positions
  and typing are UI state; one command per completed gesture.
- **Local commands** (`SetDraft`, `ActivateRow`, `SkipRest`) pass through `dispatch` so voice
  and notifications can call them, but carry `local: true` and never enter the outbox.
- **The outbox is ordered by `clientTs`**, sent in batches to `apply_commands`; confirmed
  commands are removed, refused ones are marked, repaired from the server and shown once. `priority: low` commands go
  after normal ones and never keep the offline indicator on.
- **Last write wins by `clientTs`**; a command older than a row's `updated_at` changes only its
  own fields and never rolls back newer ones.
- **Ephemeral state** (expanded card, accordion, rest countdown derived from `doneAt + restSec`)
  never enters the persistent store and is never a command.
- **Derived numbers are never persisted** on the phone beyond cached snapshots of server
  views, which are marked as cache and refreshed online.
- **Stable selector identity:** selectors return referentially stable results for unchanged
  inputs; no inline object/array/lambda props on hot-path components.
- **Normalized store, point updates.** Entities by id plus ordered id lists. A full projection
  only when a workout opens and after a repair; dispatch, pull and Realtime apply their
  `RowChange[]` through `applyTouchedRows`. No command re-reads more than it changed.
- **No history queries on the hot path.** SetDraft, LogSet, EditSet, ActivateRow and LogUiEvent
  read no history; last time's sets are cached per workout and exercise and re-read only when
  a history row changes. Caches and queues are bounded.
- **One gesture = one transaction and one store notification** (`GestureRunner`,
  `store.batch`). A gesture group is all-or-nothing on the phone; on the server its commands
  are ordered so any prefix is valid.
- **Subscriptions by slice.** Components read through `useAppStore` / `useAppStoreShallow`
  with a selector of their own slice; never the whole store or a whole collection, never a
  selector that builds a new object without equality (lint enforces).
- **Proof tests:** a new command or screen gets a query-count case (`countingDb`: statements
  constant in cards and history, zero history reads on the hot path) and a render-count case.
- **Convergence and idempotency suites are release gates:** every new command gets a case
  where the offline queue replays on the server to the same state, and a replay of the same
  `commandId` changes nothing.
