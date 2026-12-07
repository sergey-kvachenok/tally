---
paths:
  - 'supabase/**'
---

# Supabase rules

Decisions and their reasons: `docs/knowledge-map/decisions/data-model.md` (schema, access,
integrity) and `offline.md` (dispatcher, sync).

- **Access control and persisted integrity are Postgres's** (CLAUDE.md, "Who owns what").
  Client reads go through RLS; the read policies that exist are listed in `data-model.md`.
  Clients write workout state through one security-definer entry point, `apply_commands`,
  which verifies the caller, the tables, operations and columns it may write, and that every
  id and reference belongs to the caller's account. The other writers are named in
  `data-model.md` ("One write path"). No authorization lives in Edge Function code.
- **The legacy per-kind path is frozen.** The call graph rooted at `cmd_apply_kind_legacy`
  (every `apply_<kind>` and the `cmd_*` helpers only it reaches) gets no new function and no
  change, and is deleted at the client-switch cutover. The maintained code (the dispatcher,
  envelope checks, `apply_row_changes` and its helpers, integrity rules) may change and stays
  generic: nothing in it names a command kind, and there is never a second per-command
  applier. The cutover task computes the exact deletion list by following calls from
  `cmd_apply_kind_legacy` in the replayed catalog (`pg_proc`); nobody keeps it by hand.
- **Client-switch cutover.** A server-reaching command ships once the phone's normal send path
  carries its `changes`. The cutover task references its plan item or issue, tests a persisted
  outbox of the previous build on upgrade (every queued envelope applied, upgraded or
  explicitly retired), and states what permits deleting the legacy handler. Until then the
  legacy path keeps serving envelopes without `changes`.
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
