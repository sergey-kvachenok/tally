---
paths:
  - 'supabase/**'
---

# Supabase rules

- **RLS is the only authorization.** Every user-owned table enables RLS and copies the policy
  template of `migrations/0001_profiles.sql` (`is_active_user(user_id)`); no authorization in
  Edge Function code, no role matrix anywhere. A row references only rows of its own
  account: every key between two user-owned tables is composite, `(ref, user_id)` →
  `parent (id, user_id)` (0052); a meta-test finds a plain one.
- **One write path.** State tables are written only through `apply_commands`: clients have no
  insert, update, delete or truncate grant on any table (default privileges included); the
  device upsert is the one direct write. The owner template grants reads only.
- **Schema is normalized:** one table per entity, snake_case, explicit columns with check
  constraints; no JSON columns in place of fields. `command_log.payload` is the single
  documented exception (audit, not state).
- **Migrations are the schema.** `migrations/NNNN_<topic>.sql`, forward-only, applied to dev
  by CI on merge to `develop`, to prod on merge to `main`. The schema must be readable
  without code.
- **Edge Functions are thin routers over SQL functions.** Business rules live in
  `packages/shared`; SQL holds data invariants and entitlement math only. `apply_commands`
  applies each command in its own transaction in `client_ts` order; a refusal of one does not
  stop the rest.
- **The server applies row changes, never a command's rules.** A command that carries
  `changes` (the `RowChange[]` its shared applier wrote on the phone) is applied by
  `apply_row_changes` (0051): whitelisted tables and ops, columns of the table, ids and
  references of the caller's account, `mergeRowChange` clocks. The per-command `apply_<kind>`
  functions are legacy: until the client sends `changes`, a new command still gets its SQL
  `apply_<kind>`, none after the client switch (rule: `.claude/rules/commands.md`).
- **Idempotency:** `command_log(command_id)` is kept forever; a repeated `command_id` (same
  kind and payload) answers its stored result with `duplicate: true` and writes nothing; a
  repeat with a different kind or payload refuses with `command_id_reused`. `changes` are
  stored with the envelope but not compared.
- **Secrets:** service-role key and the model key exist only as function secrets. The anon
  key is public by design. Account and project identifiers (Supabase refs and org id, Sentry
  org, EAS project id) never appear in tracked files; workflows read them from repository
  variables, docs use placeholders.
- **Stats formulas** (e1RM, tonnage) use the same constants as `packages/shared/src/stats`;
  a test proves equality.
- **Tests:** `tests/*.test.ts` run every migration on an embedded Postgres (PGlite) in
  `pnpm test`: every policy (owner reads, stranger denied, blocked user cannot write), no
  client write grant but the device upsert, every view and SQL function, the seed. pgTAP on a local Supabase is added in CI when the CLI runs.
- Timestamps are `timestamptz` in UTC. No `now()` in domain functions that take a client
  time; `applied_at` is the only server clock.
