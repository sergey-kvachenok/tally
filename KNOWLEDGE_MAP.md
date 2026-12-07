# Knowledge Map — index

Last updated: 2026-12-07

Index of reusable units (CLAUDE.md §3). Rows live in shards under `docs/knowledge-map/`;
this file only says which shard covers what. Do NOT read every shard.

**How to use**

1. Pick the 1–3 shards whose Covers/Keywords match the task. Always add the `shared-*` shard
   of the concept (the contract layer probably has it already).
2. Look up a symbol or concept across all shards at once:
   `rg -n "theme|palette" docs/knowledge-map`
3. Decisions (binding rules and the "why") live in `docs/knowledge-map/decisions/` — read the
   topic file before changing behaviour in that area.

**How to update** (same change that adds / renames / moves / deletes an exported unit)

- Edit the row in the shard that owns the file's folder. One symbol = one row in one shard.
- File paths are relative to the shard's package: `shared-*` = `packages/shared`,
  `mobile-*` = `apps/mobile`, `supabase-*` = `supabase`.
- Purpose ≤ ~120 chars, Notes ≤ ~70: what it does + the one gotcha.
- Bump the "Last updated" date above. No change log — git log is the history.
- A new shard or decision topic gets a row below. `pnpm map:check` verifies the shards.

## Symbol shards (`docs/knowledge-map/`)

| Shard                   | Covers                                                                                                                                   | Keywords                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `shared-model.md`       | `packages/shared/src/model` — constants, user schemas, route builders                                                                    | status, locale, theme name, unit, route, tab, profile, settings                           |
| `shared-commands.md`    | `packages/shared/src/commands` — vocabulary, payloads, appliers, describe                                                                | command, kind, payload, apply, inverse, RowChange, ReadModel, refusal, toast              |
| `shared-stats.md`       | `packages/shared/src/stats` — pure formulas shared with SQL                                                                              | e1RM, one rep max, Epley, tonnage                                                         |
| `shared-testing.md`     | `packages/shared/src/testing` — ids, clock, row factories, in-memory model                                                               | fixture, factory, memory model, round trip, convergence                                   |
| `shared-i18n.md`        | `packages/shared/src/i18n` — message keys and ru/en/pl catalogs                                                                          | i18n, message key, locale, translation                                                    |
| `mobile-theme.md`       | `apps/mobile/src/lib/theme` — tokens, themes, provider, contrast                                                                         | theme, palette, token, font, radius, contrast, dark mode                                  |
| `mobile-app.md`         | `apps/mobile/app`, `src/config`, `src/lib/{i18n,haptics,library,preview}`, `src/components` — screens, env, UI kit, web previews         | env, tabs, screen, button, stub, messages                                                 |
| `mobile-db.md`          | `apps/mobile/src/lib/db` — local SQLite migrations and DDL                                                                               | sqlite, migration, outbox, view_cache, sync_meta                                          |
| `mobile-store.md`       | `apps/mobile/src/lib/store`, `src/lib/analytics` — store, dispatch, toasts, UI events                                                    | dispatch, zustand, selector, projection, undo, toast, uuid, screen_view, tap              |
| `mobile-workout.md`     | `apps/mobile/src/features/workout` — workout screen: feed, set rows, active row, rules                                                   | workout, feed, card, set row, stepper, placeholder, warm-up, reorder, stopwatch           |
| `mobile-sync.md`        | `apps/mobile/src/lib/sync`, `src/lib/runtime`, `src/lib/errors` — outbox sender, pull, Realtime, session, bootstrap, error sink + Sentry | outbox, apply_commands, pull, realtime, session, network, offline, runtime, sentry, error |
| `supabase-schema.md`    | `supabase/migrations` — tables, functions, policies, views                                                                               | profiles, RLS, is_active_user, catalog, workouts, sets, views                             |
| `supabase-functions.md` | `supabase/functions` — Edge Functions (thin routers over SQL)                                                                            | edge function, apply_commands, handler, Deno, batch cap                                   |
| `supabase-tests.md`     | `supabase/tests`, `supabase/seed` — PGlite harness, fixtures, catalog seed                                                               | harness, SchemaDb, fixtures, catalog.json, seed                                           |

## Decision topics (`docs/knowledge-map/decisions/`)

| Topic               | Covers                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `commands.md`       | binding rules of the command vocabulary: envelope, idempotency, inverse, voice flag                  |
| `data-model.md`     | schema invariants: LWW by client_ts, RLS templates, soft delete, anonymization, placeholders context |
| `offline.md`        | local storage, outbox, sync order, conflicts, two devices                                            |
| `platform.md`       | Expo / EAS / Supabase choices: environments, fingerprint, pnpm layout, dependency policy             |
| `workout-screen.md` | workout screen rules: active row, placeholders until S5, "✓" chain, timed sets, units, menus         |
| `voice.md`          | two parsing paths, grammar before model, refusals, what voice may never do                           |
