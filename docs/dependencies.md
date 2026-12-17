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

A row says why a package is here; the authoritative place to look up its pinned version is where
it is declared:
the `package.json` of the root and of each workspace that `pnpm-workspace.yaml` lists (resolved
in `pnpm-lock.yaml`), or, for a package imported through an `npm:` specifier, that specifier (the
row names the file). "Latest release" and "Checked" are what the registry showed on the checked
date.

| Package                             | Why                                                                                                                                                                                                                                                                   | License    | Latest release       | Checked    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------- | ---------- |
| `@babel/core`                       | Peer of babel-preset-expo / Metro transforms; declared so pnpm resolves one copy                                                                                                                                                                                      | MIT        | 8.1.5 (2026-12-02)   | 2026-12-06 |
| `eslint`                            | Lint runner for boundaries, no-default-export, no-floating-promises, hex/font bans                                                                                                                                                                                    | MIT        | 10.16.0 (2026-11-27) | 2026-12-06 |
| `eslint-import-resolver-typescript` | Resolves `@/*` and workspace exports so boundaries sees real targets                                                                                                                                                                                                  | ISC        | 4.4.6 (2026-12-04)   | 2026-12-06 |
| `eslint-plugin-boundaries`          | Workspace layer rules (shared ← app, ui domain-free, lib, config)                                                                                                                                                                                                     | MIT        | 7.4.5 (2026-11-25)   | 2026-12-06 |
| `eslint-plugin-react-hooks`         | rules-of-hooks and exhaustive-deps in components — **exception:** its latest release (2026-04-17) is the React team's current one; replace if nothing ships by 2027-03                                                                                                | MIT        | 7.1.1 (2026-04-17)   | 2026-12-06 |
| `@electric-sql/pglite`              | Embedded PostgreSQL for the schema tests in `pnpm test` (`supabase/tests`); pinned to a release whose embedded major version is the hosted one (`supabase/config.toml`; `supabase/tests/migrations.test.ts` fails otherwise), since later releases embed newer majors | Apache-2.0 | 0.6.3 (2026-12-08)   | 2026-12-17 |
| `@eslint/js`                        | ESLint core recommended rule set (same repo and maintainers as eslint) — **exception:** Released with ESLint 10 (2026-02); lives in the eslint repo whose latest release is 2026-11-27                                                                                | MIT        | 10.0.1 (2026-02-06)  | 2026-12-06 |
| `expo`                              | Expo SDK 58: build system, config plugins, Metro, EAS integration                                                                                                                                                                                                     | MIT        | 58.1.3 (2026-12-12)  | 2026-12-16 |
| `expo-constants`                    | Reads `extra` (appEnv, EAS projectId) at runtime                                                                                                                                                                                                                      | MIT        | 58.0.16 (2026-11-11) | 2026-12-06 |
| `expo-crypto`                       | UUID v4 for commandId / entity ids inside dispatch                                                                                                                                                                                                                    | MIT        | 58.0.9 (2026-11-26)  | 2026-12-06 |
| `expo-dev-client`                   | Development build with a custom native runtime (Expo Go is not supported)                                                                                                                                                                                             | MIT        | 58.0.23 (2026-12-12) | 2026-12-16 |
| `expo-doctor`                       | Checks SDK / dependency compatibility (`pnpm --filter @tally/mobile doctor`)                                                                                                                                                                                          | MIT        | 1.21.9 (2026-11-26)  | 2026-12-06 |
| `expo-font`                         | Config plugin that bundles the vendored fonts natively                                                                                                                                                                                                                | MIT        | 58.0.12 (2026-11-11) | 2026-12-06 |
| `expo-linking`                      | Deep links and the app scheme required by expo-router                                                                                                                                                                                                                 | MIT        | 58.0.17 (2026-11-11) | 2026-12-06 |
| `expo-localization`                 | System locale → ru/en/pl                                                                                                                                                                                                                                              | MIT        | 58.0.5 (2026-10-19)  | 2026-12-06 |
| `expo-router`                       | File-based navigation: the tabs of requirements 1 and the full-screen stacks                                                                                                                                                                                          | MIT        | 58.1.0 (2026-12-12)  | 2026-12-16 |
| `expo-splash-screen`                | Splash config plugin                                                                                                                                                                                                                                                  | MIT        | 58.0.15 (2026-11-26) | 2026-12-06 |
| `expo-sqlite`                       | Local database and command outbox                                                                                                                                                                                                                                     | MIT        | 58.0.19 (2026-12-12) | 2026-12-16 |
| `expo-status-bar`                   | Status bar style following the theme                                                                                                                                                                                                                                  | MIT        | 58.0.6 (2026-12-08)  | 2026-12-16 |
| `expo-system-ui`                    | Root background colour per colour scheme                                                                                                                                                                                                                              | MIT        | 58.0.7 (2026-10-28)  | 2026-12-06 |
| `expo-updates`                      | OTA updates on channels dev / prod with fingerprint runtime version                                                                                                                                                                                                   | MIT        | 58.0.23 (2026-11-26) | 2026-12-06 |
| `@expo/metro-runtime`               | Metro runtime of the web target; web is only the screen preview build (`pnpm screenshots`, decisions/platform.md)                                                                                                                                                     | MIT        | 58.0.19 (2026-12-08) | 2026-12-16 |
| `globals`                           | Node globals for the flat ESLint config                                                                                                                                                                                                                               | MIT        | 17.15.0 (2026-12-01) | 2026-12-06 |
| `jscpd`                             | Zero-duplication gate (`pnpm dup`)                                                                                                                                                                                                                                    | MIT        | 5.4.3 (2026-11-08)   | 2026-12-06 |
| `jsdom`                             | Browser window for the render tests (react-native-web components, render counts, leaks); tests only                                                                                                                                                                   | MIT        | 31.0.1 (2026-11)     | 2026-12-07 |
| `playwright`                        | Screenshots of the web previews in 4 themes × 2 modes (`scripts/screenshots.mjs`); browsers installed separately                                                                                                                                                      | Apache-2.0 | 1.65.2 (2026-11)     | 2026-12-07 |
| `prettier`                          | Formatting                                                                                                                                                                                                                                                            | MIT        | 3.10.2 (2026-12-03)  | 2026-12-06 |
| `react`                             | UI runtime (version pinned by Expo SDK 58)                                                                                                                                                                                                                            | MIT        | 19.3.1 (2026-10-14)  | 2026-12-06 |
| `react-dom`                         | Renderer of the web preview target (react-native-web); never in the phone app                                                                                                                                                                                         | MIT        | 19.3.1 (2026-12)     | 2026-12-07 |
| `react-native`                      | Native runtime (pinned by Expo SDK 58)                                                                                                                                                                                                                                | MIT        | 0.89.1 (2026-12-15)  | 2026-12-16 |
| `react-native-gesture-handler`      | Peer of expo-router's navigators; stepper and drag gestures                                                                                                                                                                                                           | MIT        | 3.5.1 (2026-12-01)   | 2026-12-06 |
| `react-native-reanimated`           | Peer of expo-router's navigators; undo toast animations                                                                                                                                                                                                               | MIT        | 4.8.1 (2026-12-04)   | 2026-12-06 |
| `react-native-safe-area-context`    | Safe-area insets for screens and the bottom action                                                                                                                                                                                                                    | MIT        | 5.11.1 (2026-11-03)  | 2026-12-06 |
| `react-native-screens`              | Native screen containers for expo-router                                                                                                                                                                                                                              | MIT        | 4.31.0 (2026-12-04)  | 2026-12-16 |
| `react-native-web`                  | Web preview target of the screens (expo export -p web) for screenshots; native modules degrade there                                                                                                                                                                  | MIT        | 0.21.4 (2026-10-08)  | 2026-12-07 |
| `react-native-worklets`             | Runtime required by react-native-reanimated 4                                                                                                                                                                                                                         | MIT        | 0.14.1 (2026-12-01)  | 2026-12-06 |
| `@sentry/react-native`              | Crash and error reports to Sentry (project tally-mobile) and source-map upload from EAS Build / `eas update`; version pinned by Expo SDK 58 (`npx expo install`); native module                                                                                       | MIT        | 8.38.0 (2026-12-03)  | 2026-12-07 |
| `@supabase/supabase-js`             | Auth (anonymous sign-in) and the sender's `apply_commands` call, which no server answers yet (`decisions/offline.md`); imported only in `src/lib/sync`                                                                                                                | MIT        | 2.120.0 (2026-11-30) | 2026-12-06 |
| `@types/jsdom`                      | Types of jsdom for the render-test setup                                                                                                                                                                                                                              | MIT        | 30.0.0 (2026-10-04)  | 2026-12-07 |
| `@types/react`                      | React types for TSX in apps/mobile                                                                                                                                                                                                                                    | MIT        | 19.3.3 (2026-11-25)  | 2026-12-06 |
| `@types/react-dom`                  | Types of react-dom/client used by the render-test harness                                                                                                                                                                                                             | MIT        | 19.3.0 (2026-09)     | 2026-12-07 |
| `typescript`                        | Type checker; strict flags in tsconfig.base.json — **exception:** series and when it moves: [decisions/platform.md](knowledge-map/decisions/platform.md), "TypeScript 6.0.x, not 7"                                                                                   | Apache-2.0 | 7.0.2 (2026-07-08)   | 2026-12-06 |
| `typescript-eslint`                 | Type-aware lint rules (strictTypeChecked, no-floating-promises)                                                                                                                                                                                                       | MIT        | 8.74.0 (2026-11-23)  | 2026-12-06 |
| `vite`                              | Peer of vitest; its module runner (`runnerImport`) runs the TypeScript of the local schema generator (`scripts/generate-local-schema.mjs`)                                                                                                                            | MIT        | 8.4.1 (2026-12-02)   | 2026-12-06 |
| `vitest`                            | Unit tests in packages/shared and apps/mobile pure modules                                                                                                                                                                                                            | MIT        | 5.1.2 (2026-11-25)   | 2026-12-06 |
| `zod`                               | Boundary schemas: commands, rows, env; types via z.infer                                                                                                                                                                                                              | MIT        | 4.6.7 (2026-10-12)   | 2026-12-06 |
| `zustand`                           | The store screens read (delta projection of SQLite, sync status, toast); written only by dispatch and sync                                                                                                                                                            | MIT        | 5.1.0 (2026-11-06)   | 2026-12-06 |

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
