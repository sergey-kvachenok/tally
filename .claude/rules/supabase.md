---
paths:
  - 'supabase/**'
---

# Supabase rules

Decisions and their reasons: `docs/knowledge-map/decisions/data-model.md` (schema, access,
integrity), `offline.md` (dispatcher, sync) and `account.md` (account functions). There is no
migration at present: the entry point, the write helpers and the log named below are the target
step 2b builds (`offline.md`, the list of what is not built yet).

- **Postgres enforces access and persisted integrity authoritatively** (CLAUDE.md, "Who owns
  what"). Client reads go through RLS (the policies: `data-model.md`). Clients write workout
  state through one security-definer entry point, `apply_commands`: it verifies the caller and
  the tables, operations and columns it may write, refuses a write to an existing row of
  another account, binds every new user-owned row to the caller, and the composite keys keep
  references inside the account where the schema requires it (shared references follow their
  own schema rules). Other writers: `data-model.md`, "One write path". An Edge Function checks
  only that a credential is present and well-formed; every authorization decision is SQL's.
- **One generic write path.** The dispatcher, the envelope checks, `apply_row_changes` and its
  helpers and the integrity rules stay generic: nothing in them names a command kind, and no
  per-command SQL applier is added.
- **Schema is normalized:** one table per entity, snake_case, explicit columns with check
  constraints; no JSON columns in place of fields. `command_log.payload` is the single
  documented exception (audit, not state).
- **Migrations are the schema** (`migrations/NNNN_<topic>.sql`), deployed by CI
  (`decisions/platform.md`). Until the first install (what counts and whether it happened:
  `decisions/platform.md`, "First install"; read it before rewriting a migration or resetting
  the dev database), migrations may be rewritten and the dev database reset; the phone's local
  SQLite migrations follow the same rule. From that install on they are forward-only, with compatibility for the installed
  version: a shipped definition is superseded in a forward migration. Read the live definitions
  after all migrations (the replayed catalog), not an old migration's text; new work reuses a
  domain, a catalog fact, a policy helper or an existing function.
- **Edge Functions are thin routers over SQL functions.** The dispatcher:
  `decisions/offline.md`, "Server dispatcher"; idempotency: `decisions/commands.md`.
- **Tests:** schema tests (`tests/*.test.ts`) run every migration on an embedded Postgres
  (PGlite) in `pnpm test`; the step that adds the first migration brings that harness back
  (`tests/README.md`). pgTAP is not run (it needs a local Supabase in CI).
- **Time.** Timestamps are `timestamptz` in UTC. Wall time (`now()`) never decides what a
  command writes: a function that takes a client time uses it. `now()` stamps bookkeeping
  columns (`created_at`, `updated_at`, `applied_at`) and bounds a pull (`sync_pull_bound()`).
