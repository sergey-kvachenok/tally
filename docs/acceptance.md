# Acceptance — one line per criterion, with the date it was last verified

Rows come from the requirements and plan §6 "Приёмка". A slice is done when its rows carry a
date. Verified on a dev build on the phone unless marked "CI".

## S0 — repository, environments, CI/CD, rules

| Criterion                                                                                | Where            | Verified                                      |
| ---------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------- |
| A PR with a deliberately committed fake key is blocked by gitleaks                       | CI               | pending (first PR)                            |
| Merge into `develop` produces an OTA update of "Tally Dev" on next launch                | CI + phone       | pending (`eas init`)                          |
| "Tally" and "Tally Dev" installed side by side, pointing at different Supabase projects  | phone            | pending                                       |
| Switching theme in settings changes colours and fonts of every component without restart | phone            | pending (settings screen S11; provider ready) |
| A new theme is one new token file; the type refuses a missing field                      | code             | 2026-12-06                                    |
| Every palette passes 4.5:1 text contrast in 4 themes × 2 modes                           | `pnpm test`      | 2026-12-06                                    |
| Stepper: long press accelerates, tap on number opens keyboard, dot and comma equal       | phone            | pending (UI kit, S3)                          |
| Interface strings exist in ru/en/pl through keys                                         | `pnpm typecheck` | 2026-12-06                                    |
| `pnpm typecheck`, `lint`, `test`, `dup`, `map:check` green                               | CI               | 2026-12-06 (local)                            |

## S1 — schema, RLS, catalog, anonymous sign-in

| Criterion                                                                                      | Where       | Verified                          |
| ---------------------------------------------------------------------------------------------- | ----------- | --------------------------------- |
| Migrations apply from scratch on a clean Postgres                                              | `pnpm test` | 2026-12-06 (PGlite)               |
| User B sees no rows of user A (workouts, exercises, sets); B cannot write as A                 | `pnpm test` | 2026-12-06 (PGlite)               |
| A blocked user reads and writes nothing; unblocking returns everything                         | `pnpm test` | 2026-12-06 (PGlite)               |
| SQL e1RM and volume equal `packages/shared/src/stats` on fixtures                              | `pnpm test` | 2026-12-06                        |
| Check constraints equal the shared constants; `features` equals `FEATURES`                     | `pnpm test` | 2026-12-06                        |
| Catalog seed: 100–150 exercises, ru/en/pl names, one primary muscle, idempotent                | `pnpm test` | 2026-12-06                        |
| Local SQLite migrations apply and mirror every server state table                              | `pnpm test` | 2026-12-06 (node:sqlite)          |
| pgTAP green on a local Supabase                                                                | CI          | pending (CLI unavailable offline) |
| After first launch SQLite holds the catalog and user_id; a higher catalog_version pulls deltas | phone       | pending (sync layer, S2)          |
