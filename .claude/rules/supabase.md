---
paths:
  - 'supabase/**'
---

# Supabase rules

Decisions and their reasons: `docs/knowledge-map/decisions/data-model.md` (schema, access,
integrity) and `offline.md` (dispatcher, sync).

- **Postgres enforces access and persisted integrity authoritatively** (CLAUDE.md, "Who owns
  what"). Client reads go through RLS (the policies: `data-model.md`). Clients write workout
  state through one security-definer entry point, `apply_commands`: it verifies the caller and
  the tables, operations and columns it may write, refuses a write to an existing row of
  another account, binds every new user-owned row to the caller, and the composite keys keep
  references inside the account where the schema requires it (shared references follow their
  own schema rules). Other writers: `data-model.md`, "One write path". An Edge Function checks
  only that a credential is present and well-formed; every authorization decision is SQL's.
- **The legacy per-kind path is frozen.** The call graph rooted at `cmd_apply_kind_legacy`
  (every `apply_<kind>` and the `cmd_*` helpers only it reaches) gets no new function and no
  change, and is deleted at the client-switch cutover. The maintained code (the dispatcher,
  envelope checks, `apply_row_changes` and its helpers, integrity rules) may change and stays
  generic: nothing in it names a command kind, and there is never a second per-command
  applier.
- **Client-switch cutover** (requirements on that task, referenced to its plan item or
  issue). A server-reaching command ships once the phone's normal send path carries its
  `changes`; until the legacy handler goes, it keeps serving envelopes without them. Before
  deleting it, the task shows how every supported sender and every accepted persisted envelope
  format is handled, tests an outbox holding the oldest supported format, and, for a format it
  retires, states how unsent user data is preserved or how the user decides. Deletion
  candidates come from the live legacy call graph; each is checked against the surviving entry
  points, triggers, policies, views and dynamic SQL; the deletion migration is replayed and the
  surviving RPC and grants are exercised.
- **Schema is normalized:** one table per entity, snake_case, explicit columns with check
  constraints; no JSON columns in place of fields. `command_log.payload` is the single
  documented exception (audit, not state).
- **Migrations are the schema**, forward-only (`migrations/NNNN_<topic>.sql`; the one decided
  exception: the planned squash of 0001–0050), deployed by CI (`decisions/platform.md`). A
  shipped definition is superseded in a forward migration. Read the live definitions after all
  migrations (the replayed catalog), not an old migration's text; new work reuses a domain, a
  catalog fact, a policy helper or an existing function.
- **Edge Functions are thin routers over SQL functions.** `apply_commands` applies each command
  in its own transaction in `client_ts` order; a refusal of one does not stop the rest.
- **Idempotency:** `command_log(command_id)` is kept forever; a repeated `command_id` (same
  kind and payload) answers its stored result with `duplicate: true` and writes nothing; a
  repeat with a different kind or payload refuses with `command_id_reused`. `changes` are
  stored with the envelope but not compared.
- **Tests:** `tests/*.test.ts` run every migration on an embedded Postgres (PGlite) in
  `pnpm test` (`tests/README.md`). pgTAP is not run (it needs a local Supabase in CI).
- **Time.** Timestamps are `timestamptz` in UTC. Wall time (`now()`) never decides what a
  command writes: a function that takes a client time uses it. `now()` stamps bookkeeping
  columns (`created_at`, `updated_at`, `applied_at`) and bounds a pull (`sync_pull_bound()`).
