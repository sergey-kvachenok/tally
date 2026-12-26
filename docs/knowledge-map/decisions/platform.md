# Decisions — platform

Still in the code until step 3a: the address and the key of the dev project of Supabase, which reach
the app from the EAS environment (`docs/setup.md`, "Expo / EAS"), and the states of the sync in the
preview and the screenshots. Nothing of it is extended.

- **Stack.** React Native + Expo (development build via EAS; Expo Go is not supported because of
  native modules), TypeScript, expo-router, SQLite on the phone; Android first, iOS after the public
  release (the plan). The server of step 19: `account.md`, "The server".
- **The dev project of Supabase** (owner, 26 Dec 2026) is never switched off: the server of step 19
  is built on it. Nothing deploys to it any more. After step 3a is checked it is emptied, with the
  owner's word, of the old tables, functions and test users, and kept.
- **Two environments on one phone.** `APP_ENV` (dev / prod) selects `app.tally.dev` / `app.tally`,
  the name "Tally Dev" / "Tally" and the EAS Update channel `dev` / `prod`. Keys live in GitHub /
  EAS Secrets.
- **Runtime version policy**: `fingerprint`. An OTA update never reaches an incompatible
  native build. CI builds natively only when EAS has no usable build of the profile for the
  commit's runtime version (`apps/mobile/deploy/native-build.ts`), not when the fingerprint differs
  from the previous push: that misses a failed run and a build made by hand. The profiles and steps
  are the deploy workflows' (`.github/workflows/deploy-dev.yml`, `deploy-prod.yml`).
- **pnpm with `nodeLinker: hoisted`.** Metro expects a flat `node_modules`; the workspace
  package `@tally/shared` is consumed from TypeScript sources through its `exports` map.
- **TypeScript 6.0.x, not 7.** typescript-eslint's type-aware rules support `<6.1`; the
  native compiler (7.x) is adopted when that range opens. Re-check each quarter
  (`docs/dependencies.md`).
- **Themes.** The themes, each light and dark: requirements 1 and 8, registry `THEMES`
  (`apps/mobile/src/lib/theme/themes/index.ts`). The colours of all but the first, and whether
  the themes differ only by palette or by fonts and shapes too, are open (requirements 1, 8.4). A theme stays one
  `ThemeTokens` file that can carry its own fonts and shapes, and no code assumes a palette-only
  theme; the token files today carry their own fonts and radii (`themes/chalk.ts`, `clay.ts`,
  `steel.ts`, `night.ts`). The look is requirements 10; the prototype's look in «Мел» is the
  reference the screenshots are compared with (owner, 16 Dec 2026).
- **Fonts are vendored** (`apps/mobile/assets/fonts`, OFL-1.1) and registered by the
  `expo-font` config plugin; font family names equal file names without extension.
- **Icons.** The app icon is the approved logo, an SVG file used as it is
  (`apps/mobile/assets/icons/logo.svg`); nothing draws or transcribes the sign. The PNG files
  beside it are renders of that file for the launchers, which accept only raster icons: the
  icon, the Android adaptive foreground (the logo scaled into the safe zone, on the logo's
  ground colour, which `app.config.ts` reads from the SVG) and a monochrome layer for Android
  13+ themed icons. They are replaced together with the SVG. Both apps use the same icon files;
  the dev app is told apart by its name.
- **Dependency policy:** `docs/dependencies.md`.
- **Branches** (owner, 16 Dec 2026). Each part of a step is a branch and a pull request of its own.
  The orchestrator pushes it and opens the pull request into `develop`, so CI
  (`.github/workflows/ci.yml`) runs at its head; developer agents never push, and pushing a step
  branch needs no separate approval. `develop` is protected on GitHub, so nothing reaches it but a
  merged pull request (what the protection requires: `docs/setup.md`, "GitHub"); `main` does not
  exist on the remote yet and is protected when it is first pushed. The orchestrator merges a part
  by merging its pull request on GitHub with a merge commit, never a squash, so its commits keep
  their SHAs, as soon as the merge gate (CLAUDE.md, "Definition of done") is met, without asking the
  owner each time (owner, 26 Dec 2026); the local `develop` is then fast-forwarded from the remote.
  Deployment runs only through the deploy workflows: a merge into `develop` runs
  `.github/workflows/deploy-dev.yml`; `main` deploys to prod (`deploy-prod.yml`), and anything that
  reaches it is a release (merging `develop` → `main`) that needs the owner's approval.
- **First install.** The first build on which the owner logs real workouts, a development build
  included. It ends rewritable migrations (`local-data.md`, "Migrations") and free changes of the
  file's format (`backup-file.md`). The owner records it here with its date and build (step 17v); an
  agent reads this line before rewriting a migration or the format. Recorded: none (25 Dec 2026).
- **The pilot** runs from the first install to the public release, without sign-in, server or
  subscription.
  - Putting a release on the owner's phone is an act of its own, with the owner's word. An
    unfinished step is not released; what is new is tried in "Tally Dev". Steps 19–23 reach the owner
    as one release, when all are ready.
  - An update that changes the database first passes on a copy of the previous released version with
    data. After it the old version never returns: a mistake is corrected by a new release. An urgent
    fix starts from the released version.
  - The file is the only protection for the whole pilot, until the public release: the owner saves it
    outside the phone once a week and before every update that changes the database.
- **The "Tally" build for direct install** (step 17b) has the permanent name, signing key and build
  numbers that Google Play will accept later, and is never submitted to a store by itself.
- **The system's own backup.** What goes into Android's cloud backup and what into a transfer from
  phone to phone is set apart, decided by the owner before step 17 and proven by a real restore.
  Data set aside for «Вернуть как было» and the snapshots go into neither; of the session:
  `backup-file.md`, "Security of the file"; of the right to write copies: `account.md`, "Cloud copies".
- **Native modules and the fingerprint.** Adding or removing a native module changes the
  fingerprint, so the first merge after it needs a new development build
  (`eas build --profile development`) before OTA updates reach phones; when CI makes its own build:
  "Runtime version policy" above.
- **Haptics, the lock screen, notifications and sound** (what they do: `workout-screen.md`)
  need native modules: each arrives with its step and its row in `docs/dependencies.md`, and
  changes the fingerprint (a new development build).
- **React Compiler is not enabled:** `app.config.ts` sets no `reactCompiler` (the Babel plugin
  arrives only through `babel-preset-expo`), and enabling it is a build change of its own. Memo,
  stable callbacks and per-id selectors are written by hand and held by render tests.
- **Error reporting: Sentry.** `@sentry/react-native` (version bundled by SDK 58) is a native
  module plus the `@sentry/react-native/expo` config plugin: it changes the fingerprint, so a
  new development build (`eas build --profile development`) is needed before it reaches a
  phone. Metro runs through `getSentryExpoConfig` (debug ids), so source maps uploaded by EAS
  Build (plugin) and after `eas update` (`sentry-expo-upload-sourcemaps dist` in the deploy
  workflows) match the bundles. Org, project and auth token exist only in the build
  environment (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`); without the token the
  upload is skipped. The sentry-cli binary comes from its per-platform optional package; no
  install script runs (`pnpm-workspace.yaml` `permissions`).
- **Dragging: `react-native-gesture-handler` takes the touch, `Animated` moves the element**
  (`components/ui/sortable-list.tsx`). React Native's own touch responder answers through JavaScript, after
  Android's native list has decided: on the emulator (24 Dec 2026) the list took the finger in 9 of 12
  drags. The pan of an element is decided on the native side at the first move, so a finger on an element
  never scrolls the list and a finger beside the elements does. Its callbacks run in JavaScript: the drag
  needs no worklets. It needs the root view of the library, in `app/_layout.tsx`. Near the top or the
  bottom edge the list (`drag-scroll.tsx`) scrolls by itself; the place of the element is the way of the
  finger plus the way of the list. Every list the user orders is this one; the order it ends in is one
  command.
- **Web is a preview target only.** `react-native-web`, `react-dom` and `@expo/metro-runtime` exist
  for screenshots of the screens (`pnpm screenshots`, `web.output: 'single'`); no user runs the web
  build. On web there is no SQLite: `src/lib/runtime/use-app-runtime.web.ts` fills the store from
  `src/lib/preview` (a fixture on the shared memory model, picked by the query of any screen: its
  keys and the page state that answers them, `src/lib/preview/preview-query.ts`; the exercise
  catalog is the one the app ships with, and exercises of the user's own stand beside it,
  `PREVIEW_EXERCISE`). A command goes through the production command builder and the shared appliers
  into that model and the store (`src/lib/preview/preview-dispatcher.ts`), so a saved form leads
  where it does on the phone, a command with an inverse shows its "Undo" toast, and a reload forgets
  it all. Production logic never branches on the platform; only `.web.ts` files differ. Hermes
  bytecode is not built in the screenshot path.
- **Screenshots** are generated, not kept: `docs/screenshots/` is ignored; the script
  (`scripts/screenshots.mjs`) writes every tab × theme × mode, and the library and the form of an
  exercise in the states a tap, a search, typing or a held tile opens. It fails, right before the
  capture, on a tab without its screen's content, on another theme or mode than it asked for, and on
  a library or a form in another state: per state the script names what is chosen, the elements that
  must show text and the ones that must be absent (`libraryStates`, `formStates`; the search has its
  words and its answer per language of the app, and `--locale` takes no other). It first checks that
  the start route opens the first tab. Playwright's Chromium is installed separately
  (`npx playwright install chromium`) or taken from `PLAYWRIGHT_BROWSERS_PATH`.
