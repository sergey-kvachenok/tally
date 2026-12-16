# Decisions — offline

The app works fully without the network from the first launch (requirements 8). What the user
sees without it: requirements 1 (an inactive action names its reason), 7 «Без сети» and 8. The
account and the erase: `account.md`.

Target per the requirements; the code does not have this yet: the queue waiting behind an open
refusal (the phone still sends the changes after it: `SENDABLE_SQL` in
`apps/mobile/src/lib/db/outbox.ts`, `apps/mobile/src/lib/sync/outbox-sender.ts`; the server still
applies the rest of a batch: `apply_commands` in
`supabase/migrations/0032_upsert_lww_merge_guard_user_lock.sql`); the `moved` and `deleted`
answers (`classifyOutcome` has no such class: `apps/mobile/src/lib/sync/outcome-class.ts`); no
other phone's commands reaching this one (the Realtime subscription and the replay of other
phones' `command_log` still run, in `apps/mobile/src/lib/`: `sync/engine-realtime.ts`,
`sync/pull-command-log.ts`, `sync/foreign-command.ts`, `db/applied-foreign.ts`; `ClaimWorkout`,
`packages/shared/src/commands/apply/apply-claim-workout.ts`, still moves a running workout between
phones); `changes` in every envelope (one without them still takes the per-command SQL path,
`cmd_apply_kind_legacy` in `supabase/migrations/0051_apply_row_changes.sql`: `deliberate-twins.md`,
"Removal"). Each item lands with its step; until then an agent keeps the old behaviour working and
extends none of it.

- **Source of truth** is Postgres state tables; `command_log` is audit and analytics raw
  material, never state.
- **What the phone keeps** (SQLite, expo-sqlite): the library (the catalog copy, the user's
  changes over it, own exercises and groups), programs, settings, the running workout, the sets
  that «Прошлый раз» reads (requirements 3.2), the last body weight (requirements 7) and what it
  has not sent. It keeps no statistics, no history views and no copy of the server's
  «Лучший раз»: those are read from the server when it answers (`data-model.md`, "Statistics"). The
  exercise catalog and the ready programs ship inside the app as text, so the first launch
  works offline; pictures or videos, if they ever come, are network only.
- **Queue.** Every change applies locally first, then enters the outbox. It is sent only while
  the network and the session are there and no refusal is open (requirements 8: one "not
  sending" state with three reasons). The unsent count («Не отправлено») is the waiting
  changes: a refused change is counted on the refusal plaque instead, and telemetry is never a
  change (requirements 8). Batches go to `apply_commands`, applied in `clientTs` order, one transaction per
  command. A batch holds at most `OUTBOX_BATCH_SIZE` commands and `OUTBOX_BATCH_BODY_BYTES` of
  envelopes, so the largest envelope the server stores always fits and the Edge Function's body
  ceiling is never reached; a send answered 413 or 5xx, or not answered, halves the next batch
  (down to one command) and each delivered batch doubles it back.
- **One place classes a server answer** (`classifyOutcome`, `sync/outcome-class.ts`). Applied
  (a duplicate too): the command leaves the outbox. A server error (`apply_failed`, a refusal
  without a reason, a command left unanswered, any failed request: network, timeout, HTTP
  error, unreadable body) keeps the command where it is: the flush stops there and the scheduler
  retries with its backoff. `outbox.attempts` counts the failed sends of the command the queue
  waits on, and only of it; at `SAVE_RETRY_ALERT_ATTEMPTS` it is reported once (`save_stuck`).
  A flush that failed before sending anything (registration, a local error, deferred rows) is
  reported once per run of that failure (a send or a success ends the run).
  A call refused for want of the stored user's session is the session's loss (below). `moved`
  and `deleted` erase the phone (CLAUDE.md, "Invariants"; `account.md`). Any other refusal is a rule refusal: the command
  stays in the outbox with its `refusal_reason` and its rows (nothing overwrites them), and the
  queue waits behind it. A refused telemetry kind (vocabulary flag `telemetry`; no user data)
  leaves the outbox and is reported.
- **The user decides about a refusal** with «Повторить» and «Убрать» (requirements 8; a count,
  no list; both need the network and the session). "Retry" clears the refusal mark and sends
  again in order; the server answers a refusal it logged by command id again, so a retry saves
  only what the server did not log until it evaluates the command anew. "Discard" replaces the
  refused commands' rows by the server's copies (deleted when the server has none; rows a
  waiting command wrote are deferred) and removes the commands in one transaction; its "Undo"
  (`UNDO_WINDOW_MS`) restores the rows and the outbox rows exactly. Without the server's copies
  nothing changes and a toast says so. Phone-only rows are never asked of the server.
- **System writers never dispatch.** Pull (the account load, below), the deferred retry and the
  session gate write SQLite and the store through the sync write helpers (`writeServerRows`,
  `projectInto`, `patchSync`, the outbox helpers). The sync-queue gestures ("Retry", "Discard"
  and its "Undo") are the one exception among user gestures to "user-initiated changes go
  through dispatch" (CLAUDE.md, "Invariants"): they change the outbox and bring back server
  copies, are never sent, and write only through those helpers; the "Undo" of a discard
  restores what it took instead of dispatching an inverse.
- **Losing the session.** A stored user whose session is gone (none persisted, another user's,
  or supabase-js dropped it after a refresh it could not use) stops sync (no send, pull or
  discard); the app keeps working, changes wait, and the loss is reported once. A session that
  could not be refreshed for lack of network is not a loss: it is checked again before the next
  send. Recovery is the user's sign-in (`account.md`), never a silent new sign-in.
- **Every server call carries the stored user's session.** Without it supabase-js would send
  the anon key and RLS would answer "no rows", which a discard or the deferred retry would
  read as "the server has none". So the app's only gateway (`createSessionGateway`; lint keeps
  the raw one inside `lib/sync`) takes, before every call, the access token of the persisted
  session when it is the stored user's and sends it itself as `Authorization` (a session
  dropped after the check gives 401, never the anon key). Without that token the call fails
  like an unreachable server (retried), never an empty success.
- **Every request settles.** The Supabase client's fetch (`withRequestTimeout`) gives each
  request `REQUEST_TIMEOUT_MS` for its headers and its whole body (PostgREST, Edge Functions
  and the auth refresh alike); on timeout the request is aborted and fails like the network: a
  dead link never hangs a flush, a pull, a discard or `getSession` (a timed-out refresh keeps
  the session: unreachable, not signed out).
- **Conflicts.** Last write wins (`data-model.md`).
- **Pull** loads the account's rows into the phone (sign-in into an existing account,
  transfer, sign-in after a sign-out). It reads `sync_pull_bound()` once (the start of the oldest open transaction, or now) and reads
  strictly before it; each table after its own cursor, keyset-paged by `(updated_at, key)`,
  never by offset. A row an outbox command (waiting or refused) wrote is never overwritten; a
  server row wins a natural-key clash. A row not written (held by an outbox command, or refused
  by SQLite: reported once) is deferred (`pull_deferred`) and fetched again by id on every pull
  and flush until written.
- **A fetched copy never undoes a confirm.** Pull, a discard and the deferred retry read the
  rows outbox commands hold before they fetch; those rows stay held at write time even if a
  flush confirmed the command meanwhile, and are fetched again by the next retry.
- **Server dispatcher.** `apply_commands` (SQL, security definer, caller = `auth.uid()`)
  orders a batch by `clientTs`, then position. Each command runs in its own subtransaction: a
  refusal rolls back that command only and is logged. Copies of one command id are serialized
  by a transaction-scoped advisory lock; a logged id answers its replay (`commands.md`,
  "Idempotency"). The `command_log` row is inserted once, with its final result. After a rule
  refusal the rest of the batch is not applied: those changes wait (requirements 8,
  «Сервер не принял изменение»; target, above).
- **Row changes.** Every envelope carries `changes` (the `RowChange[]` its shared applier
  wrote), applied by `apply_row_changes`; the kind is audit only (a PascalCase name). Tables
  and ops: the server-owned allowlist `cmd_row_change_tables()`; `ui_events` rows are inserted
  once. Keys are camelCase columns of the table; `createdAt`, `updatedAt` and generated columns
  are ignored; `userId` (and a ui event's `deviceId`) is the caller's; a named `id` equals the
  change's; each change's `clientTs` is the command's. Every id is free or the caller's, and
  every reference is to a row of the caller's account (composite keys). Rows merge by the
  last-write-wins rule of `data-model.md`. Per table one read, one delete and one upsert in list
  order; deletes run child-first, writes parent-first by the tables' depth in the foreign keys;
  a row created by an upsert gets the column defaults under its fields. The command is atomic.
  The envelope cap (`cmd_max_envelope_bytes()`, shared `MAX_ENVELOPE_BYTES`) applies to the
  whole envelope, `changes` included.
- **Refusal mapping.** SQLSTATE classes 22/23 (casts, checks, keys) become `invalid_payload`
  (logged); a unique violation of `workouts_active_idx` is `active_workout_exists`. Temporary
  classes 40, 53 and 55P03 are raised again: the batch fails and the phone retries. Anything
  else is `apply_failed`, never logged, so a resend applies. An envelope `command_log` cannot
  hold (over `cmd_max_envelope_bytes()`, or `clientTs` other than the shared
  `z.iso.datetime()`) is refused `invalid_payload`, unlogged. Server-only codes: shared
  `SERVER_ONLY_REFUSAL_REASONS`.
- **Devices.** Every command's `deviceId` must be a `devices` row of the caller, else
  `device_not_registered`, unlogged. The phone upserts its `devices` row before its first send
  (marked per user in `sync_meta`); a `device_not_registered` answer re-registers and resends
  that command (and the ones after it) once; a second one is a rule refusal.
- **Loud degradation.** Every sync failure nothing else surfaces (send, a command stuck at the
  head of the queue, retry or discard of a refusal, pull, an unreadable row, a dropped
  telemetry refusal, registration, a lost session, runtime start) goes to one sink,
  `reportSyncError`; `dispatch` never throws (`local_apply_failed`).
- **Local deletes take phone-only rows along.** A command that deletes a set, a card or a
  workout also deletes the phone-only rows that point at it, explicitly, because the phone's
  SQLite has no cascades; a pull, a discard or the deferred retry that deletes such a row
  locally does the same.
