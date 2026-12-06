# Decisions — platform

- **Stack.** React Native + Expo (development build via EAS; Expo Go is not supported because
  of native modules), TypeScript, expo-router; Supabase (Postgres, Auth, Edge Functions) on
  the free tier; Android first, iOS after the gym test.
- **Two environments on one phone.** `APP_ENV` (dev / prod) selects `app.tally.dev` / `app.tally`,
  the name "Tally Dev" / "Tally", the icon with the DEV plate, and the EAS Update channel
  `dev` / `prod`. Supabase projects: dev `<supabase-dev-ref>`, prod `<supabase-prod-ref>`
  (identifiers only; keys live in GitHub / EAS Secrets).
- **Runtime version policy `fingerprint`.** An OTA update never reaches an incompatible
  native build. CI compares the fingerprint and runs EAS Build only when it changed.
- **pnpm with `nodeLinker: hoisted`.** Metro expects a flat `node_modules`; the workspace
  package `@tally/shared` is consumed from TypeScript sources through its `exports` map.
- **TypeScript 6.0.x, not 7.** typescript-eslint's type-aware rules support `<6.1`; the
  native compiler (7.x) is adopted when that range opens. Re-check each quarter
  (`docs/dependencies.md`).
- **Fonts are vendored** (`apps/mobile/assets/fonts`, OFL-1.1) and registered by the
  `expo-font` config plugin; font family names equal file names without extension.
- **Icons.** One app icon (Chalk colours) plus a monochrome layer for Android 13+ themed
  icons; dev icon carries a DEV plate. `pnpm icons` regenerates placeholders until the real
  mark lands.
- **Dependency policy.** Open source (MIT / Apache / BSD / OFL), latest release ≤6 months,
  TypeScript types, a row in `docs/dependencies.md`; `pnpm deps:check --online` enforces it
  in CI monthly and on every dependency change.
- **Branches.** `develop` → dev (db push, functions deploy, `eas update --channel dev`,
  EAS Build on fingerprint change); `main` → prod (same + `eas submit` to the closed test
  track). Branch protection on both; red scans block merge.
- **Native modules and the fingerprint.** `expo-network` (S2) is a native module: it changes
  the fingerprint, so the first merge after it needs a new development build (`eas build
--profile development`) before OTA updates reach phones; CI runs EAS Build on the change.
  `@supabase/supabase-js` and `zustand` are JavaScript only. The Supabase session persists in
  `expo-sqlite/kv-store` (already native), so no AsyncStorage module is added.
- **Local database.** One `tally.db` opened with expo-sqlite's synchronous API (appliers read
  synchronously); WAL journal; foreign keys stay off because pull and Realtime deliver rows in
  any order. Migrations run on start, versioned by `PRAGMA user_version`.
