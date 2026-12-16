# Dependencies — why each one is here

Policy: open source (MIT / Apache / BSD / OFL), latest release not older than
6 months, living issues, TypeScript types. Checked when added and once a quarter (`pnpm deps:check`
offline verifies every dependency has a row; `pnpm deps:check --online` verifies release age; CI runs
it on every dependency change and monthly). A dead library is replaced, not kept.

Versions of Expo modules, react, react-native and their peers are the ones Expo SDK 58 bundles
(`expo/bundledNativeModules.json`); `npx expo install --check` confirms them.

Last full check: 2026-12-06.

## Vulnerability scan exceptions

The `vulnerable dependencies` job (`.github/workflows/ci.yml`, osv-scanner) fails on any known
vulnerability in `pnpm-lock.yaml`. A finding is first removed by updating the parent that pulls the
vulnerable version in, within the policy above. Only what no such update removes may become an
exception in [`osv-scanner.toml`](../osv-scanner.toml): one `[[IgnoredVulns]]` entry per advisory,
never a package-wide or blanket ignore and never a forced override of a transitive version. Each
entry carries an `effectiveUntil` date, so the scan turns red again by itself, and a `reason` that
states why the finding is acceptable (only what was verified, such as a dependency path that is
build-time only and absent from the app bundle) and which upstream release removes it.

## npm packages

| Package                             | Version    | Why                                                                                                                                                                                    | License    | Latest release       | Checked    |
| ----------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------- | ---------- |
| `@babel/core`                       | `7.29.17`  | Peer of babel-preset-expo / Metro transforms; declared so pnpm resolves one copy                                                                                                       | MIT        | 8.1.5 (2026-12-02)   | 2026-12-06 |
| `@electric-sql/pglite`              | `0.6.1`    | Embedded Postgres (WASM) for schema tests: migrations, RLS, views and seed run in `pnpm test` without a Supabase CLI or network                                                        | Apache-2.0 | 0.6.1 (2026-11-27)   | 2026-12-06 |
| `eslint`                            | `10.16.0`  | Lint runner for boundaries, no-default-export, no-floating-promises, hex/font bans                                                                                                     | MIT        | 10.16.0 (2026-11-27) | 2026-12-06 |
| `eslint-import-resolver-typescript` | `4.4.6`    | Resolves `@/*` and workspace exports so boundaries sees real targets                                                                                                                   | ISC        | 4.4.6 (2026-12-04)   | 2026-12-06 |
| `eslint-plugin-boundaries`          | `7.4.5`    | Workspace layer rules (shared ← app, ui domain-free, lib, config)                                                                                                                      | MIT        | 7.4.5 (2026-11-25)   | 2026-12-06 |
| `eslint-plugin-react-hooks`         | `7.1.1`    | rules-of-hooks and exhaustive-deps in components — **exception:** 7.1.1 (2026-04-17) is the React team's current release; replace if nothing ships by 2027-03                          | MIT        | 7.1.1 (2026-04-17)   | 2026-12-06 |
| `@eslint/js`                        | `10.0.1`   | ESLint core recommended rule set (same repo and maintainers as eslint) — **exception:** Released with ESLint 10 (2026-02); lives in the eslint repo whose latest release is 2026-11-27 | MIT        | 10.0.1 (2026-02-06)  | 2026-12-06 |
| `expo`                              | `58.1.1`   | Expo SDK 58: build system, config plugins, Metro, EAS integration                                                                                                                      | MIT        | 58.1.1 (2026-12-02)  | 2026-12-06 |
| `expo-constants`                    | `~58.0.16` | Reads `extra` (appEnv, EAS projectId) at runtime                                                                                                                                       | MIT        | 58.0.16 (2026-11-11) | 2026-12-06 |
| `expo-crypto`                       | `~58.0.9`  | UUID v4 for commandId / entity ids inside dispatch                                                                                                                                     | MIT        | 58.0.9 (2026-11-26)  | 2026-12-06 |
| `expo-dev-client`                   | `~58.0.22` | Development build with a custom native runtime (Expo Go is not supported)                                                                                                              | MIT        | 58.0.22 (2026-11-26) | 2026-12-06 |
| `expo-doctor`                       | `1.21.9`   | Checks SDK / dependency compatibility (`pnpm --filter @tally/mobile doctor`)                                                                                                           | MIT        | 1.21.9 (2026-11-26)  | 2026-12-06 |
| `expo-font`                         | `~58.0.12` | Config plugin that bundles the vendored fonts natively                                                                                                                                 | MIT        | 58.0.12 (2026-11-11) | 2026-12-06 |
| `expo-haptics`                      | `~58.0.8`  | Haptics of the UI principles: light on steppers and choices, medium on "✓", the timed set's signal (native module)                                                                     | MIT        | 58.0.8 (2026-11-11)  | 2026-12-07 |
| `expo-linking`                      | `~58.0.17` | Deep links and the app scheme required by expo-router                                                                                                                                  | MIT        | 58.0.17 (2026-11-11) | 2026-12-06 |
| `expo-localization`                 | `~58.0.5`  | System locale → ru/en/pl                                                                                                                                                               | MIT        | 58.0.5 (2026-10-19)  | 2026-12-06 |
| `expo-network`                      | `~58.0.6`  | Network state: triggers the outbox sender when the network returns; target: tells the actions that need the network (requirements 1), not `offline-indicator.tsx` (native)             | MIT        | 58.0.6 (2026-11-26)  | 2026-12-06 |
| `expo-router`                       | `~58.0.34` | File-based navigation: the tabs of requirements 1 and the full-screen stacks                                                                                                           | MIT        | 58.0.34 (2026-12-02) | 2026-12-06 |
| `expo-splash-screen`                | `~58.0.15` | Splash config plugin                                                                                                                                                                   | MIT        | 58.0.15 (2026-11-26) | 2026-12-06 |
| `expo-sqlite`                       | `~58.0.18` | Local database and command outbox                                                                                                                                                      | MIT        | 58.0.18 (2026-11-17) | 2026-12-06 |
| `expo-status-bar`                   | `~58.0.5`  | Status bar style following the theme                                                                                                                                                   | MIT        | 58.0.5 (2026-11-11)  | 2026-12-06 |
| `expo-system-ui`                    | `~58.0.7`  | Root background colour per colour scheme                                                                                                                                               | MIT        | 58.0.7 (2026-10-28)  | 2026-12-06 |
| `expo-updates`                      | `~58.0.23` | OTA updates on channels dev / prod with fingerprint runtime version                                                                                                                    | MIT        | 58.0.23 (2026-11-26) | 2026-12-06 |
| `@expo/metro-runtime`               | `~58.0.18` | Metro runtime of the web target; web is only the screen preview build (`pnpm screenshots`, decisions/platform.md)                                                                      | MIT        | 58.0.18 (2026-12-02) | 2026-12-07 |
| `globals`                           | `17.15.0`  | Node globals for the flat ESLint config                                                                                                                                                | MIT        | 17.15.0 (2026-12-01) | 2026-12-06 |
| `jscpd`                             | `5.4.3`    | Zero-duplication gate (`pnpm dup`)                                                                                                                                                     | MIT        | 5.4.3 (2026-11-08)   | 2026-12-06 |
| `jsdom`                             | `31.0.1`   | Browser window for the render tests (react-native-web components, render counts, leaks); tests only                                                                                    | MIT        | 31.0.1 (2026-11)     | 2026-12-07 |
| `fast-check`                        | `4.11.0`   | Property tests: random command sequences prove point updates equal the full projection; tests only                                                                                     | MIT        | 4.11.0 (2026-11-21)  | 2026-12-07 |
| `playwright`                        | `1.63.0`   | Screenshots of the web previews in 4 themes × 2 modes (`scripts/screenshots.mjs`); browsers installed separately                                                                       | Apache-2.0 | 1.65.2 (2026-11)     | 2026-12-07 |
| `prettier`                          | `3.10.2`   | Formatting                                                                                                                                                                             | MIT        | 3.10.2 (2026-12-03)  | 2026-12-06 |
| `react`                             | `19.3.0`   | UI runtime (version pinned by Expo SDK 58)                                                                                                                                             | MIT        | 19.3.1 (2026-10-14)  | 2026-12-06 |
| `react-dom`                         | `19.3.0`   | Renderer of the web preview target (react-native-web); never in the phone app                                                                                                          | MIT        | 19.3.1 (2026-12)     | 2026-12-07 |
| `react-native`                      | `0.88.1`   | Native runtime (pinned by Expo SDK 58)                                                                                                                                                 | MIT        | 0.88.1 (2026-10-27)  | 2026-12-06 |
| `react-native-gesture-handler`      | `~3.3.0`   | Peer of expo-router's navigators; stepper and drag gestures                                                                                                                            | MIT        | 3.5.1 (2026-12-01)   | 2026-12-06 |
| `react-native-reanimated`           | `4.7.1`    | Peer of expo-router's navigators; undo toast and timer bar animations                                                                                                                  | MIT        | 4.8.1 (2026-12-04)   | 2026-12-06 |
| `react-native-safe-area-context`    | `~5.11.1`  | Safe-area insets for screens and the bottom action                                                                                                                                     | MIT        | 5.11.1 (2026-11-03)  | 2026-12-06 |
| `react-native-screens`              | `~4.30.1`  | Native screen containers for expo-router                                                                                                                                               | MIT        | 4.31.0 (2026-12-04)  | 2026-12-06 |
| `react-native-web`                  | `~0.21.4`  | Web preview target of the screens (expo export -p web) for screenshots; native modules degrade there                                                                                   | MIT        | 0.21.4 (2026-10-08)  | 2026-12-07 |
| `react-native-worklets`             | `0.13.0`   | Runtime required by react-native-reanimated 4                                                                                                                                          | MIT        | 0.14.1 (2026-12-01)  | 2026-12-06 |
| `@sentry/react-native`              | `~8.28.1`  | Crash and error reports to Sentry (project tally-mobile) and source-map upload from EAS Build / `eas update`; version pinned by Expo SDK 58 (`npx expo install`); native module        | MIT        | 8.38.0 (2026-12-03)  | 2026-12-07 |
| `@sentry/deno`                      | `11.23.0`  | Edge Function `apply_commands` error reports to Sentry (project tally-edge); pinned `npm:` specifier in `supabase/functions/_shared/sentry.ts`, not a workspace dependency             | MIT        | 11.23.0 (2026-12-02) | 2026-12-07 |
| `@supabase/supabase-js`             | `2.120.0`  | Auth (anonymous sign-in), the `apply_commands` Edge Function call and pull selects; the Realtime subscription until it goes (`decisions/offline.md`); imported only in `src/lib/sync`  | MIT        | 2.120.0 (2026-11-30) | 2026-12-06 |
| `@types/jsdom`                      | `30.0.0`   | Types of jsdom for the render-test setup                                                                                                                                               | MIT        | 30.0.0 (2026-10-04)  | 2026-12-07 |
| `@types/react`                      | `~19.3.0`  | React types for TSX in apps/mobile                                                                                                                                                     | MIT        | 19.3.3 (2026-11-25)  | 2026-12-06 |
| `@types/react-dom`                  | `~19.3.0`  | Types of react-dom/client used by the render-test harness                                                                                                                              | MIT        | 19.3.0 (2026-09)     | 2026-12-07 |
| `typescript`                        | `6.0.3`    | Type checker; strict flags in tsconfig.base.json — **exception:** 6.0.3 kept: typescript-eslint supports `<6.1`; 7.0.2 (2026-07-08) adopted when the range opens                       | Apache-2.0 | 7.0.2 (2026-07-08)   | 2026-12-06 |
| `typescript-eslint`                 | `8.74.0`   | Type-aware lint rules (strictTypeChecked, no-floating-promises)                                                                                                                        | MIT        | 8.74.0 (2026-11-23)  | 2026-12-06 |
| `vite`                              | `8.4.1`    | Peer of vitest                                                                                                                                                                         | MIT        | 8.4.1 (2026-12-02)   | 2026-12-06 |
| `vitest`                            | `5.1.2`    | Unit tests in packages/shared and apps/mobile pure modules                                                                                                                             | MIT        | 5.1.2 (2026-11-25)   | 2026-12-06 |
| `zod`                               | `4.6.7`    | Boundary schemas: commands, rows, env; types via z.infer                                                                                                                               | MIT        | 4.6.7 (2026-10-12)   | 2026-12-06 |
| `zustand`                           | `5.1.0`    | The store screens read (delta projection of SQLite, sync status, toast); written only by dispatch and sync                                                                             | MIT        | 5.1.0 (2026-11-06)   | 2026-12-06 |

## Vendored assets (not npm dependencies)

| Asset                                        | Where                      | Why                                       | License                                             |
| -------------------------------------------- | -------------------------- | ----------------------------------------- | --------------------------------------------------- |
| Onest 500–800                                | `apps/mobile/assets/fonts` | Chalk theme typeface (design passport C)  | OFL-1.1 (`assets/fonts/licenses/onest.LICENSE.txt`) |
| Manrope 500–800                              | `apps/mobile/assets/fonts` | Clay theme typeface (passport A)          | OFL-1.1                                             |
| IBM Plex Sans 400–700, IBM Plex Mono 500–700 | `apps/mobile/assets/fonts` | Steel theme text and numbers (passport B) | OFL-1.1                                             |
| Golos Text 400–700, Unbounded 500–700        | `apps/mobile/assets/fonts` | Night theme text and numbers (passport D) | OFL-1.1                                             |

The per-theme typefaces are what the code ships today; whether themes keep fonts of their own is
open (requirements 1; `docs/knowledge-map/decisions/platform.md`, "Themes") and decided with the
look (requirements 10).
Font files come from the `@expo-google-fonts/*` packages (MIT wrapper, OFL fonts); they are copied
rather than depended on because those packages ship every weight and some are released rarely.

## GitHub Actions

Pinned to major tags, or to an exact release tag when the action publishes no major tag; Dependabot
keeps them current. The Supabase CLI that `supabase/setup-cli` installs is pinned to an exact
release by the `version` input in both deploy workflows, which Dependabot does not update: the
author bumps it by hand at the quarterly check (or when a needed fix ships), in a PR into
`develop` that changes both workflows after reading the release notes for breaking changes.

| Action                                                        | Why                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| `actions/checkout`, `actions/setup-node`, `pnpm/action-setup` | checkout, Node, pnpm with cache                      |
| `gitleaks/gitleaks-action`                                    | secret scanning on every PR                          |
| `google/osv-scanner-action`                                   | dependency vulnerability scan                        |
| `semgrep/semgrep-action` (`semgrep ci`)                       | static analysis                                      |
| `supabase/setup-cli`                                          | `supabase db push`, `functions deploy`               |
| `expo/expo-github-action`                                     | `eas update`, `eas build`, `eas submit`, fingerprint |
