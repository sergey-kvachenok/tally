# Decisions — data model

- **Every user-owned state table** has `id` (client uuid), `user_id`, `created_at`,
  `updated_at`, `client_ts` (`user_settings`: keyed by `user_id`, no `created_at`). `updated_at` is the server clock (trigger) and only drives sync
  pulls; `client_ts` is the device clock of the last write and decides last-write-wins. A
  command whose `clientTs` is older than the row's `client_ts` changes only its own fields.
- **RLS templates, nothing else.** `add_owner_policies` (owner CRUD), `add_append_only_policies`
  (logs), `add_reference_policies` (catalog, plans). Every policy goes through
  `is_active_user`: a blocked or deleted account reads and writes nothing. `command_log`,
  `voice_quota`, `entitlements`, `promo_redemptions` are read-only for clients; `admin_users`
  and `promo_codes` have no policy at all (server functions only).
- **Function grants are explicit.** New functions are executable by no client by default
  (default privileges revoked for PUBLIC, `anon`, `authenticated`); a migration grants the
  ones clients call (`apply_commands`, `sync_pull_bound`) and every helper an RLS policy or
  a client view calls. Column defaults and extension functions that client writes evaluate
  need explicit grants too. Schema helpers (`add_*_policies`, `add_updated_at_trigger`,
  trigger functions) are revoked from clients. Tests assert no `apply_` / `cmd_` function
  but `apply_commands` is callable by clients, and every function a policy or a public view
  calls is executable by `authenticated`. Column defaults (`pg_attrdef`) and functions a
  later `create extension` adds are outside that test: grant them explicitly in the same
  migration.
- **Administrators are rows of `admin_users`**, not a GUC: visible and editable in the panel
  per environment, no superuser, survives restarts. `is_admin()` is the only check. In the SQL
  editor set `request.jwt.claim.sub` to your id before reading `v_admin_user_summary`.
- **Enum-like columns are text + check**, mirroring the `as const` constants of
  `packages/shared`; `supabase/tests/constants.test.ts` fails when either side drifts.
- **Soft delete.** Workouts: `deleted_at` + 30 days (`purge_trash`, `TRASH_RETENTION_DAYS`).
  Templates, programs, exercises: `archived_at`; catalog rows: `retired_at`. Hard deletes
  happen only inside a workout (sets, notes) and cascade from the parent.
- **Anonymization.** `profiles.deleted_at` marks a deleted account; after 30 days the identity
  is unlinked and `anonymized_at` set; rows stay (no email or name exists anywhere).
- **Placeholder context** = (exercise, template id, user), any template version, latest
  first: index `workouts(user_id, template_id, started_at desc)` + `workout_exercises(user_id,
exercise_id, workout_id)` + `sets(workout_exercise_id, set_no)`.
- **Muscles live only in `*_exercise_muscles`** with a role; at most one primary (partial
  unique index). A user override row set replaces the catalog set as a whole.
- **Notes are one table** (`notes`): workout note when `workout_exercise_id` is null,
  exercise note otherwise; one of each per target.
- **Catalog delta.** Every seed run stamps changed rows with the JSON `catalogVersion`;
  removed entries are retired, never deleted. A phone pulls rows with
  `catalog_version > local`.
- **Statistics formulas exist twice by design** (`packages/shared/src/stats` and SQL
  `e1rm_kg` / `set_volume_kg`); `supabase/tests/stats-views.test.ts` proves equality on
  fixtures. Views are security invoker; only `v_admin_user_summary` is owner-rights.
- **Schema tests run on PGlite** (`pnpm test`): migrations from scratch, RLS, views, seed.
  pgTAP is added when a local Supabase runs in CI.
- **Command functions bypass RLS** (`apply_<kind>` are security definer, callable only inside
  `apply_commands`): every read and write filters by the caller's id, and every id a payload
  references must be the caller's own row (`cmd_is_owned`). Numeric payload values with more
  decimals than the column stores, or beyond its range, are refused, never rounded; the Zod
  bounds come from the shared `DecimalColumn` constants of each numeric(p, s) column.
- **plpgsql `apply_<kind>` functions** follow the shared applier's check order in one body;
  the ~40-line function cap of CLAUDE.md applies to TypeScript. Repeated checks and writes are
  extracted into `cmd_` helpers (card content, insert card, written later, restore).
