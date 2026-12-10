---
paths:
  - 'apps/mobile/**'
---

# Mobile app rules (Expo, expo-router)

- Screen files in `app/` are THIN: compose a feature component, read params, delegate.
- Navigation only through expo-router (`Link`, `router`, `useLocalSearchParams`) and the path
  builders in `@tally/shared/model` (`APP_ROUTES`, `TAB`); never a path literal.
- At runtime `EXPO_PUBLIC_*` is read only in `src/config/env.ts` (Zod-validated); the build
  config `app.config.ts` reads the build environment. No other `process.env` in the app.
- Domain data reaches screens only through feature hooks over the store / SQLite
  (`src/lib/store`, `src/lib/db`); a screen never writes either directly.
- Colours, fonts, radii and sizes come only from `useTheme()`; numeric design values live only
  in `src/lib/theme/tokens.ts`. A new theme is one new file in `src/lib/theme/themes/` of
  shape `ThemeTokens` (what themes differ by: `decisions/platform.md`). Every new or changed
  screen is checked in every theme and mode (`pnpm screenshots`).
- `components/ui/` has zero domain vocabulary: no imports from `@tally/shared`, no feature
  imports. Touch zones and actions are at least `TOUCH` (tokens), text contrast at least
  `MIN_TEXT_CONTRAST`, font scaling to 200% must not break layout, every icon has a TalkBack
  label, animations respect reduced motion.
- All interface strings are `MESSAGE_KEY` entries rendered through `useMessages()`; ru/en/pl
  are complete by type. No abbreviations in UI copy except those the requirements write.
- Every interactive element comes from `components/ui` and is built on `TapArea` (a `testID`,
  a TalkBack label and a `LogUiEvent` tap through `trackTap`).
- Nothing keeps the screen awake and nothing loops in the background: signals and the
  forgotten-workout question are scheduled system notifications, the timer is a persisted
  record (`decisions/workout-screen.md`).
- Fonts are bundled through the `expo-font` config plugin (`app.config.ts`), never fetched.
- A change to the fingerprint policy or to the build requirements (a new development build,
  a new profile) is recorded in `docs/knowledge-map/decisions/platform.md`; a native
  dependency change by itself needs no entry.
- **Lists:** every list item is `memo`, takes an id and subscribes to its own slice; props are
  primitives and stable callbacks only; no inline lambdas, objects or styles on the hot path.
- **Frequent gestures** (drag, held ±, swipes) move through `Animated` values or component
  state, never `setState` of shared state per move and never a command per tick.
- **Locale, Intl and `t`** are created once (refreshed on foreground) — only `src/lib/i18n`
  calls `getLocales`, only the shared formatters create `Intl` objects.
- **Ticking things** (clock, stopwatch) are their own small components: a tick re-renders only
  them.
- **The workout screen has** a render-count test (`src/testing/render-harness.tsx`,
  `useRenderProbe`), a query-count test (`countingDb`) and a mount / unmount leak test, in
  `features/workout`; they are required there, not for every new screen. Its hot-path time is
  measured by hand after a slice (`pnpm --filter @tally/mobile perf`), never a gate.
