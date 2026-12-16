# Schema tests

`vitest` boots an embedded Postgres (PGlite) per file, stubs the `auth` schema and roles,
applies every migration in order and runs: migrations from scratch, RLS (owner, stranger,
blocked), same-account references (every key between user-owned tables composite with
`user_id`, found in `pg_constraint`), check constraints vs `packages/shared` constants, statistics views vs the shared
formulas, entitlement and admin views, the catalog seed, and the command layer: refusal
parity (malformed payloads and another account included) and convergence of every SQL `apply_<kind>` with the shared appliers (SetDraft and ActivateRow are local and have none) (`command-pair.ts`
runs one command through both), the row-change path `apply_row_changes` (every op on every
table, refusals, ownership, clocks, order, atomicity, and the convergence session sent with the
changes the memory model wrote: `row-changes.ts`), the `apply_commands` dispatcher (order, idempotency,
per-command atomicity, grants), last-write-wins, and the Edge Function handler. `pnpm test` runs them without a
Supabase CLI or network. pgTAP on a local Supabase is added in CI when the CLI is available.

`stats-examples.json` holds independent examples of server statistics (one finished workout and
the numbers expected from it, worked out by hand, not computed by any implementation) for the
step that builds statistics in SQL; nothing reads it yet.
