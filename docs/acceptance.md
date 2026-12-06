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
