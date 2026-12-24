---
paths:
  - 'supabase/**'
---

# Supabase rules

Decisions and their reasons: `docs/knowledge-map/decisions/data-model.md` (schema, access,
integrity), `offline.md` (dispatcher, sync) and `account.md` (account functions). The entry point,
the write helpers and the log named below are built (`migrations/0004_row_changes.sql`,
`0005_write_path.sql`); what of them is not yet: `offline.md`, the list of what is not built.

- **Before every change of the schema** (owner, 23 Dec 2026) say, and show the owner before the code:
  the one owner of each fact (CLAUDE.md, "One source of truth"; what can be derived is not stored, an
  exception needs the owner's approval); what each new key does on a delete, and that "Undo" restores
  it exactly; what happens offline and after a refusal.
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
  constraints; no JSON columns in place of fields. `command_log.envelope` is the single
  documented exception (audit, not state).
- **Table shapes are generated.** The columns, types, nullability and row-local checks of a
  synced table (one with a row schema in `ROW_SCHEMAS`) and of a catalog table (`CATALOG_TABLES`,
  which owns its key too, and `CATALOG_CHILDREN`, which owns the reference to its exercise) are
  rendered from its row schema (`decisions/data-model.md`, "Table shapes have one owner"), with
  the rules between two columns of a row (`ROW_RULES`), into a marked block in the migration of its topic (the markers:
  `supabase/schema/migration-blocks.ts`); everything else in the file is hand-written. A
  server-only table that has no row schema (the registration tables, `catalog_versions`) is
  written in its migration. A shape change
  edits the row schema and runs `scripts/generate-server-schema.mjs` (its package script: the
  root `package.json`), which rewrites the blocks and nothing else; a new table adds its two
  marker lines first. Two checks in `pnpm test` (`tests/table-shape.test.ts`): after every
  migration replays, each table has exactly the columns and checks (a catalog table: the key and
  that reference too) its row schema renders now, the durable check that holds whatever migrations got it there; and each committed block equals
  the rendering, the convenience while migrations are rewritten. After the first install shipped
  SQL is frozen: the first shape change after it gets a forward migration, the block check stops
  applying to shipped files, and the catalog check keeps comparing the end state.
- **The client's row-change metadata is generated from SQL.** Which tables a command may write,
  each table's operations, its key, its owner column, what else is unique in it and with which row of
  another such table the server deletes its rows are owned by the private allowlist
  `cmd_row_change_tables()`, the tables' primary keys, their foreign keys to `auth.users`, their unique
  constraints and their foreign keys ON DELETE CASCADE;
  `scripts/generate-row-change-metadata.mjs`
  replays the migrations and writes `packages/shared/src/model/row-change-tables.generated.ts`
  (it refuses a key of more than one column, a table without one owner column, a cascade from a row
  not named by its key and an operation `RowChange` lacks).
  `tests/row-change-tables.test.ts` fails when the committed module is not what the replay gives,
  and the shared row schemas fail to compile when the allowlist names a table without one. The
  root package script runs the server blocks, then this, then the phone's schema. The server's
  generators read shared code only through entry points that do not load the generated module,
  so they rebuild it when it is missing or broken; `tests/generation-inputs.test.ts` fails when
  one loads it.
- **Migrations are the schema** (`migrations/NNNN_<topic>.sql`), deployed by CI
  (`decisions/platform.md`). Until the first install (what counts and whether it happened:
  `decisions/platform.md`, "First install"; read it before rewriting a migration or resetting
  the dev database), migrations may be rewritten and the dev database reset; the phone's local
  SQLite migrations follow the same rule. From that install on they are forward-only, with compatibility for the installed
  version: a shipped definition is superseded in a forward migration. Read the live definitions
  after all migrations (the replayed catalog), not an old migration's text; new work reuses a
  domain, a catalog fact, a policy helper or an existing function.
- **The wire keys are generated.** The write path never spells a camelCase key or the spelling
  rule: the map of the wire keys, per form of a union (a row change per operation), and the
  record types of a sent command and a row change, which hold raw JSON, are rendered from the
  shared schemas that own them (`schema/wire-fields.ts`); hand-written SQL names a field only
  through those records or `cmd_wire_key`, which fails loudly on a column the map has not; the answer, its
  results and the refusal codes from the shared wire contract (`schema/command-answer.ts`), and
  the acceptance of a client's timestamp text from the stored precision
  (`schema/stored-instant.ts`), each into a marked block like the table shapes. A client's JSON is
  checked against the map, raw, before any conversion (a record conversion coerces, and holds a
  JSON null as SQL NULL), and re-keyed by it. The SQL text rules of the generators have one
  owner (`schema/sql-text.ts`). `tests/wire-fields.test.ts` compares the replayed map with the rendering.
  register_device's answer key is rendered the same way, from `registerDeviceAnswerSchema`. The
  shared answer rules (`validateAnswer`, `packages/shared/src/commands/answer-rules.ts`), which
  the phone settles by, run over the SQL's real answers in the write-path tests
  (`tests/write-path.ts`, `send`).
- **The client's RPC names are generated from SQL.** The functions a signed-in client may execute
  and their argument names are read from the replayed catalog (`schema/client-rpc.ts`) into
  `apps/mobile/src/lib/sync/client-rpc.generated.ts`, which the phone calls them through;
  `tests/client-rpc.test.ts` fails when the committed module leaves the replay.
- **Edge Functions are thin routers over SQL functions.** The dispatcher:
  `decisions/offline.md`, "Server dispatcher"; idempotency: `decisions/commands.md`.
- **Tests:** schema tests (`tests/*.test.ts`) run every migration on an embedded Postgres
  (PGlite, pinned to the hosted major version: `docs/dependencies.md`) in `pnpm test`, through
  `tests/harness.ts`; its Supabase stand-ins are test-only (`tests/README.md`). Each table,
  view or function for clients gets the isolation test of standing proof 1
  (`docs/acceptance.md`). pgTAP is not run (it needs a local Supabase in CI). What needs two
  sessions at once (races of the write path) runs on a real PostgreSQL of the project's major
  version through `pnpm db:races` (`races/README.md`), its own CI job, with the same stand-ins
  and migrations.
- **Functions** pin `search_path` (`set search_path = ''`) and qualify every object they use;
  only the entry points clients call are security definer. Two of the security checks hold this for
  every function of `public`.
- **Security checks.** The queries of `checks/` and the rows each must answer
  (`schema/security-checks.ts`, one owner) are run by the schema tests on the replay and by
  `deploy-dev` on the deployed project. A migration that gives clients a grant, a table to read or an
  entry point changes the expected rows there, in the same change. What only real requests show is
  checked by hand (`live/`, `pnpm db:live`). When and how: `docs/setup.md`, "After the first
  deployment".
- **Time.** Timestamps are `timestamptz` in UTC. A stored instant has the precision of
  `timestampSchema` (`packages/shared/src/model/row-fields.ts`), defined once in SQL by the
  generated `public.stored_instant()` (`supabase/schema/stored-instant.ts`): the generated column
  checks refuse an instant it would change and infinity, and server clocks are stamped through
  it. The check sees the stored instant, not the text a client sent (the cast runs first:
  `.1230001Z` rounds to `.123` and passes); the text form is enforced at the boundary, by Zod on
  the phone and by the server's envelope acceptance. Wall time (`now()`) never decides what a
  command writes: a function that takes a client time uses it. `now()` stamps bookkeeping
  columns (`created_at`, `updated_at`) and bounds a pull (`sync_pull_bound()`).
