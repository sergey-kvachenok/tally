# Decisions — offline

- **Source of truth** is Postgres state tables; `command_log` is audit and analytics raw
  material, never state.
- **Local storage** is SQLite (expo-sqlite). Permanent minimum: library, templates, program,
  settings, the current workout, the last 3 workouts per exercise context, current body
  weight. Temporary: outbox, cached history views.
- **Queue.** Every action applies locally first, then enters the outbox; online it is sent in
  batches to `apply_commands`, applied in `clientTs` order, one transaction per command. A
  batch holds at most 50 commands and `OUTBOX_BATCH_BODY_BYTES` (256 KiB) of envelopes, so a
  64 KiB envelope always fits and the server's body ceiling (`MAX_BATCH_BODY_BYTES`, 1 MB)
  is never reached; a send answered 413 or 5xx, or not answered, halves the next batch (down
  to one command) and each delivered batch doubles it back, so one batch never stalls the
  queue.
- **A server answer never deletes what the user logged.** The outbox row keeps the rows its
  local apply wrote (`touched`). `classifyOutcome` (`sync/outcome-class.ts`) is the one place
  that classes an answer. Applied (a duplicate too): the command leaves the outbox. A server
  error (`apply_failed`, a refusal without a reason, a command left unanswered, any failed
  request: network, timeout, HTTP error, unreadable body) keeps the command where it is: the
  flush stops there, no later command is sent past it, the scheduler retries with its backoff.
  `outbox.attempts` counts the failed sends of the command the queue waits on, and only of it.
  Failed sends are not reported one by one: when that command reaches
  `SAVE_RETRY_ALERT_ATTEMPTS` it is reported once (`save_stuck`) and, unless it is telemetry,
  the store's `retrying` is on ("cannot save right now, retrying") until a flush goes through;
  it keeps retrying. A flush that failed before sending anything (registration, a local error,
  deferred rows) is reported once per run of that failure (a send or a success ends the run).
  A call refused for want of the stored user's session is reported only as the session's loss,
  once. A rule refusal (any other code) quarantines the command: it stays in the outbox with
  its `refusal_reason`, out of the send order and the pending count, and keeps its rows (pull,
  the deferred retry and Realtime never overwrite them). A refused telemetry kind (vocabulary
  flag `telemetry`, not the envelope's priority; no user data, no rows) leaves the outbox and
  is reported.
- **The user decides about the quarantine.** While any command is quarantined (after a restart
  too) a persistent banner says how many actions are not saved, with "Retry" and "Discard";
  nothing is removed without that tap. The quarantine is generic: a reason code on the outbox
  row, never a kind. "Retry" clears every refusal mark (attempts start over) and sends again
  in order. Until the server evaluates a previously refused command again, "Retry" saves only
  commands whose refusal the server did not log (it replays a logged refusal by command id,
  and the command is quarantined again); the quarantined data stays safe on the phone either
  way. "Discard" replaces the quarantined commands' server rows by the server's copies
  (deleted when the server has none; rows a pending command wrote are deferred) and removes
  the commands in one transaction; its 5-second "Undo" restores the rows and the outbox rows
  exactly. Without the server's copies nothing changes and a toast says so. Phone-only rows
  (the active-row draft) are never asked of the server: Discard keeps the draft while its set
  is there (it goes with a set the discard deletes); its "Undo" keeps the drafts present then
  (they are newer) and brings back a draft the discard took along only where none is. While
  either action runs the banner's buttons are disabled, and the engine ignores a "Retry"
  during a discard.
- **Sync-queue gestures are not vocabulary commands.** "Retry", "Discard" and its "Undo", and
  "Sign in again" change the outbox and bring back server copies, never enter the outbox, are
  never sent, and write only through the sync write helpers (`writeServerRows`,
  `restoreDrafts`, the outbox helpers); the "Undo" of a discard restores what it took instead
  of dispatching an inverse. This is the one exception to "every data change is a command" and
  to "Undo dispatches the inverse command".
- **Losing the session never creates a new account.** Only a first launch (no user id in
  `sync_meta`) signs in anonymously. Once a user id is stored the phone never signs in anew
  and never changes it. A stored user whose session is gone (none persisted, another user's,
  or supabase-js dropped it after a refresh it could not use) is signed out: sync stops (no
  send, pull or discard), the store's `signedOut` shows "Signed out. Your data is safe on this
  phone" with "Sign in again", which only checks the same persisted session again, and the
  loss is reported once; the app keeps working offline on its data. A session that could not
  be refreshed for lack of network is not a loss: it is checked again before the next send.
- **Every server call carries the stored user's session.** Without it supabase-js would send
  the anon key and RLS would answer "no rows", which a discard or the deferred retry would
  read as "the server has none". So the app's only gateway (`createSessionGateway`; lint keeps
  the raw one inside `lib/sync`) takes, before every call (send, pull, select by id, device
  upsert), the access token of the persisted session when it is the stored user's, and sends
  it itself as `Authorization` (supabase-js keeps an explicit header, so a session dropped
  after the check gives 401, never the anon key). Without that token the call fails like an
  unreachable server (retried), never an empty success. Realtime is subscribed only with it,
  stops when the session is lost and starts again when it is back.
- **Every request settles.** The Supabase client's fetch (`withRequestTimeout`) gives each
  request `REQUEST_TIMEOUT_MS` for its headers AND its whole body (PostgREST, Edge Functions
  and the auth refresh alike): it reads the body inside the timer and hands supabase-js a
  response rebuilt from that text with the same status and headers. On timeout the request is
  aborted and fails like the network (Retry): a dead link never hangs a flush, a pull, a
  discard, the banner or `getSession` (a timed-out refresh keeps the session: unreachable, not
  signed out). A send that timed out makes the next batch half of what was sent, down to one
  command.
- **Conflicts.** Last write wins by `clientTs`; an older command changes only its own fields.
- **Two devices.** Each pulls changes on open and via a Realtime subscription on the user's
  `command_log` (filter `device_id <> own`). A pull reads `sync_pull_bound()` once (the
  start of the oldest open transaction, or now: every row stamped before it is committed;
  a bound over a minute behind the phone's clock is reported) and
  reads strictly before it. It first replays other devices' applied `command_log` rows after
  their cursor through the Realtime path (so deletes and discards land), skipping commands
  Realtime already applied (`applied_foreign`, kept across restarts); then each table after
  its own cursor (`last_pull_at:<table>` = `{ at, key }`), keyset-paged by `(updated_at,
key)`, never by offset; table rows win. A row an outbox command (pending or quarantined)
  wrote is never overwritten; a server row wins a natural-key clash. A row not written (held
  by an outbox command, or refused by SQLite: reported once) is deferred (`pull_deferred`) and fetched
  again by id on every pull and flush until written; the cursor may pass it. One active workout per account; the second
  phone sees "In progress on another device · Continue here" and takes it with
  `ClaimWorkout`.
- **Graphs** are Postgres views; snapshots are cached in SQLite and marked as cache.
- **Trash.** `purge_trash(clock)` (`data-model.md`) removes old deleted workouts; nothing
  schedules it yet, and anonymizing deleted accounts arrives with S11.
- **Server dispatcher.** `apply_commands` (SQL, security definer, caller = `auth.uid()`,
  refused unless `is_active_user`) orders a batch by `clientTs`, then position. Each command
  runs in its own subtransaction: a refusal rolls back that command only, is logged, and
  the batch goes on. Copies of one command id are serialized by a transaction-scoped
  advisory lock; a logged id answers its replay. The `command_log` row is inserted once,
  with its final result, because Realtime announces inserts with insert-time values.
- **Row changes.** An envelope carrying `changes` (the `RowChange[]` its shared applier wrote)
  is applied by `apply_row_changes`; one without takes the legacy per-command `apply_<kind>`.
  With `changes` the kind is audit only (a PascalCase name). Tables and ops (a server-owned
  allowlist, compared with `TABLE_NAME` minus `PHONE_ONLY_TABLES` by a test): `workouts`,
  `workout_exercises`, `sets`, `notes`, `user_exercises` upsert / update / delete;
  `user_settings` upsert / update of the caller's row; `ui_events` insert once (an existing id
  is left as it is). Keys are camelCase columns of the table; `createdAt`, `updatedAt` and
  generated columns are ignored; `userId` (and a ui event's `deviceId`) is the caller's; a
  named `id` equals the change's; each change's `clientTs` is the command's. Every id is free
  or the caller's in any account, and every reference is to a row of the caller's account
  (composite keys, enforced by the schema for every writer). Rows merge exactly like
  `mergeRowChange` (no stricter gate). Per table one read, one delete and one upsert in list
  order; deletes run child-first, writes parent-first by the tables' depth in the foreign
  keys; a row created by an upsert gets the column defaults under its fields. The command is
  atomic. The envelope cap (`cmd_max_envelope_bytes()`, shared `MAX_ENVELOPE_BYTES`) applies
  to the whole envelope, `changes` included.
- **Duplicates.** A `command_id` already logged for the same user with equal `kind` and
  `payload` (jsonb equality) answers its stored result with `duplicate: true` and writes
  nothing. Any other reuse is `command_id_reused` and is not logged. `changes` are stored with
  the envelope in `command_log.payload` but never compared: the command is its kind and payload.
- **Refusal mapping.** The legacy `apply_<kind>` return the shared refusal codes (a twin
  being removed, `deliberate-twins.md`). SQLSTATE classes 22/23 (casts, checks, keys) become
  `invalid_payload` (logged).
  Temporary classes 40, 53 and 55P03 are raised again: the batch fails and the phone retries.
  Anything else is `apply_failed`, never logged, so a resend applies. An envelope
  `command_log` cannot hold (over `cmd_max_envelope_bytes()`, or `clientTs` other than the
  shared `z.iso.datetime()`) is refused `invalid_payload`, unlogged.
  On the row-change path a malformed or not-listed change, another account's id and
  SQLSTATE 22/23 are `invalid_payload`, except a unique violation of `workouts_active_idx`:
  `active_workout_exists`.
  Server-only codes (shared `SERVER_ONLY_REFUSAL_REASONS`): `device_not_registered`,
  `apply_failed`.
- **Devices.** Every command's `deviceId` must be a `devices` row of the caller, else
  `device_not_registered`, unlogged; ClaimWorkout's target device too (logged). The phone
  upserts its `devices` row before its first send (marked per user in
  `sync_meta`); a `device_not_registered` answer re-registers and resends that command (and
  the ones after it) once; a second one quarantines it.
- **Loud degradation.** Every sync failure nothing else surfaces (send, a command stuck at
  the head of the queue, retry or discard of the quarantine, pull, an unreadable row, a
  refused foreign command, a dropped telemetry refusal, registration, a lost session,
  runtime start) goes to
  one sink,
  `reportSyncError`; `dispatch` never throws (`local_apply_failed`).
- **Deletes of another device converge by refetch.** Table pulls never see deleted rows; other
  devices' deletes reach the phone as replayed commands. When the local applier refuses one
  (its copy differs: a row missing, a pending local change), the phone defers the rows the
  command deleted on the server (shared `deletedRowsOf`: the card with its sets and note, a
  set, a note, a discarded workout with everything in it) and the deferred retry fetches them
  by id after the next flush or pull: a row the server no longer has is deleted, a row a
  pending or quarantined command holds waits until that command is confirmed or discarded. Chosen over
  applying the deletes blindly (an undo may have restored the rows since) and over server
  tombstones (a new table and pull scope for what the refetch already answers).
- **Local deletes take the draft along.** LogSet, DeleteSet, RemoveExercise and
  DiscardWorkout delete the active-row draft that points at their row; DiscardWorkout lists
  the workout's notes explicitly, because the phone's SQLite has no cascades.
- **Server deletes take the draft along on the phone.** A set, card or workout row a pull,
  discard of the quarantine or deferred retry deletes locally takes the active-row draft
  pointing at it.
- **A fetched copy never undoes a confirm.** Pull, a discard and the deferred retry read the
  rows outbox commands hold before they fetch; those rows stay held at write time even if a flush
  confirmed the command meanwhile, and are fetched again by the next retry.
- **Local migration 7 was edited in place**: it never shipped (no EAS build carried it).
