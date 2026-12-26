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
- An element whose step has not come is absent, never inactive. The one exception is «История и прогресс»
  of an exercise with workouts: inactive until step 13a, because row 5v of `docs/acceptance.md` shows its
  number. A number that may change is not
  written in a screen: requirements 8.2 «Где задаются числа» says where it lives.
- Colours, fonts, radii and sizes come only from `useTheme()`; numeric design values live only
  in `src/lib/theme/tokens.ts`. A new theme is one new file in `src/lib/theme/themes/` of
  shape `ThemeTokens` (what themes differ by: `decisions/platform.md`). Every new or changed
  screen is checked in every theme and mode (`pnpm screenshots`).
- `components/ui/` has zero domain vocabulary: no imports from `@tally/shared`, no feature
  imports. Touch zones and actions are at least `TOUCH` (tokens; only a chip and the title of an
  open row are smaller, where the prototype's gap leaves no room: zones of neighbours never
  overlap), text contrast at least `MIN_TEXT_CONTRAST` (only two may be below it: the label of
  an inactive action, whose reason under it, if it has one, meets it, and an option that was not
  chosen in a form that is only looked at, requirements 4.9), font scaling to 200% must not break
  layout (only the tab labels stop growing at `MAX_FONT_SCALE`: five of them cannot fit at
  200%), every icon has a TalkBack label, animations respect reduced motion.
- All interface strings are `MESSAGE_KEY` entries rendered through `useMessages()`; ru/en/pl
  are complete by type. No abbreviations in UI copy except those the requirements write.
- Every interactive element comes from `components/ui` and is built on `TapArea` (a `testID`
  and a TalkBack label).
- Nothing keeps the screen awake and nothing loops in the background (timers, signals and the
  lock screen: `decisions/workout-screen.md`).
- Fonts are bundled through the `expo-font` config plugin (`app.config.ts`), never fetched.
- A change to the fingerprint policy or to the build requirements (a new development build,
  a new profile) is recorded in `docs/knowledge-map/decisions/platform.md`; a native
  dependency change by itself needs no entry.
- **Lists:** every list item is `memo`, takes an id and subscribes to its own slice; props are
  primitives and stable callbacks only; no inline lambdas, objects or styles on the hot path.
- **Frequent gestures** (drag, held ±, swipes) move through `Animated` values or component
  state, never `setState` of shared state per move and never a command per tick.
- **Locale, Intl and `t`** are created once (refreshed on foreground) — only `src/lib/i18n`
  calls `getLocales`, only the shared formatters create `Intl` objects. One exception: the reader of
  the time zone (`systemZone`, `src/lib/runtime/system-clock.ts`) makes one per call, since a kept one
  goes stale; so it is asked only where the day is a fact, never by every gesture.
- **Ticking things** (clock, stopwatch) are their own small components: a tick re-renders only
  them.
- **The workout screen gets** a render-count test (`src/testing/render-harness.tsx`,
  `useRenderProbe`), a query-count test (`countingDb`) and a mount / unmount leak test; they
  are required there, not for every new screen.
