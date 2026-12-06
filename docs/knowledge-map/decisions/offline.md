# Decisions — offline

- **Source of truth** is Postgres state tables; `command_log` is audit and analytics raw
  material, never state.
- **Local storage** is SQLite (expo-sqlite). Permanent minimum: library, templates, program,
  settings, the current workout, the last 3 workouts per exercise context, current body
  weight. Temporary: outbox, cached history views.
- **Queue.** Every action applies locally first, then enters the outbox; online it is sent in
  batches to `apply_commands`, applied in `clientTs` order, one transaction per command.
- **Conflicts.** Last write wins by `clientTs`; an older command changes only its own fields.
- **Two devices.** Each pulls changes on open and via a Realtime subscription on the user's
  `command_log` (filter `device_id <> own`). One active workout per account; the second
  phone sees "In progress on another device · Continue here" and takes it with
  `ClaimWorkout`.
- **Graphs** are Postgres views; snapshots are cached in SQLite and marked as cache.
- **Trash.** `deleted_at` + 30 days; pg_cron purges daily and anonymizes deleted accounts.
- **Server dispatcher.** `apply_commands` (SQL, security definer, caller = `auth.uid()`,
  refused unless `is_active_user`) orders a batch by `clientTs`, then position. Each command
  runs in its own subtransaction: a refusal or error rolls back that command only, is logged,
  and the batch goes on.
- **Duplicates.** A `command_id` already logged for the same user with equal `kind` and
  `payload` (jsonb equality) answers its stored result with `duplicate: true` and writes
  nothing. Any other reuse is `command_id_reused` and is not logged.
- **Refusal mapping.** `apply_<kind>` returns the shared refusal codes in the shared check
  order. SQLSTATE classes 22/23 (casts, checks, keys) become `invalid_payload`, anything else
  `apply_failed`. An envelope `command_log` cannot hold is refused `invalid_payload`, unlogged.
  Server-only codes (shared `SERVER_ONLY_REFUSAL_REASONS`): `device_not_registered`,
  `apply_failed`.
- **Devices.** StartWorkout and ClaimWorkout name a device: it must be a `devices` row of the
  same user. The phone upserts its `devices` row before its first send (marked per user in
  `sync_meta`); a `device_not_registered` answer re-registers and resends that command once.
