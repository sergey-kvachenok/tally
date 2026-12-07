---
paths:
  - 'supabase/**'
---

# Supabase rules

Details and the reasons: `docs/knowledge-map/decisions/data-model.md` and `offline.md`.

- **RLS is the only authorization.** Every user-owned table gets its policies from
  `add_owner_policies` (reads only) and every policy goes through `is_active_user`; no
  authorization in Edge Function code. A row references only rows of its own account: every
  key between two user-owned tables is composite, `(ref, user_id)` → `parent (id, user_id)`;
  a meta-test finds a plain one.
- **One write path.** State tables are written only through `apply_commands`: clients have no
  insert, update, delete or truncate grant on any table (default privileges included); the
  device upsert is the one direct write.
- **Schema is normalized:** one table per entity, snake_case, explicit columns with check
  constraints; no JSON columns in place of fields. `command_log.payload` is the single
  documented exception (audit, not state).
- **Migrations are the schema.** `migrations/NNNN_<topic>.sql`, forward-only (the one decided
  exception: the planned squash of 0001–0050), applied to dev by CI on push to `develop`, to
  prod on push to `main`. The schema must be readable without code.
- **Edge Functions are thin routers over SQL functions.** Command rules live in
  `packages/shared`; SQL holds data invariants, statistics, entitlements and the purge
  (CLAUDE.md §1). `apply_commands` applies each command in its own transaction in `client_ts`
  order; a refusal of one does not stop the rest.
- **The server applies row changes, never a command's rules.** A command that carries
  `changes` (the `RowChange[]` its shared applier wrote on the phone) is applied by
  `apply_row_changes` (0051): whitelisted tables and ops, columns of the table, ids and
  references of the caller's account, last write wins by `client_ts`. No new `apply_<kind>` or
  `cmd_*` function is written and the existing ones are not extended: they are legacy, used
  until the phone sends `changes` (client switch) and deleted after it
  (`decisions/deliberate-twins.md`).
- **Idempotency:** `command_log(command_id)` is kept forever; a repeated `command_id` (same
  kind and payload) answers its stored result with `duplicate: true` and writes nothing; a
  repeat with a different kind or payload refuses with `command_id_reused`. `changes` are
  stored with the envelope but not compared.
- **Tests:** `tests/*.test.ts` run every migration on an embedded Postgres (PGlite) in
  `pnpm test`: every policy (owner reads, stranger denied, blocked user cannot write), no
  client write grant but the device upsert, views, SQL functions, the seed. pgTAP is not run
  (it needs a local Supabase in CI).
- **Time.** Timestamps are `timestamptz` in UTC. `now()` stamps only bookkeeping columns
  (`created_at`, `updated_at`, `applied_at`); a function that takes a client time never reads
  `now()` instead.
