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
