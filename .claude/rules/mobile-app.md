---
paths:
  - 'apps/mobile/**'
---

# Mobile app rules (Expo, expo-router)

- Screen files in `app/` are THIN: compose a feature component, read params, delegate. They
  are the only files with `export default` (expo-router needs it).
- Navigation only through expo-router (`Link`, `router`, `useLocalSearchParams`) and the path
  builders in `@tally/shared/model` (`APP_ROUTES`, `TAB`); never a path literal.
- `EXPO_PUBLIC_*` is read only in `src/config/env.ts` (`getEnv()`, Zod-validated). No other
  `process.env` in the app.
- Domain data reaches screens only through feature hooks over the store / SQLite
  (`src/lib/store`, `src/lib/db`). `@supabase/supabase-js` is imported only in `src/lib/sync`.
- Every data change is `dispatch(command)` (`.claude/rules/state-model.md`); a screen never
  writes to the store or the database directly.
- Colours, fonts, radii and sizes come only from `useTheme()`; no hex, no font name, no magic
  number in a component (lint enforces hex and fonts). A new theme is one new file in
  `src/lib/theme/themes/` of shape `ThemeTokens`; every component must look right in 4 themes
  × 2 modes.
- `components/ui/` has zero domain vocabulary: no imports from `@tally/shared`, no feature
  imports. Buttons ≥56 dp, touch zones ≥48 dp, text contrast ≥4.5:1, font scaling to 200%
  must not break layout, every icon has a TalkBack label, animations respect reduced motion.
- All interface strings are `MESSAGE_KEY` entries rendered through `useMessages()`; ru/en/pl
  are complete by type. No abbreviations in UI copy.
- Every interactive element has `testID` and emits a `LogUiEvent` tap (S2+).
- Nothing keeps the screen awake, no background loops; timers are scheduled notifications.
- Fonts are bundled through the `expo-font` config plugin (`app.config.ts`), never fetched.
- A native module or config-plugin change changes the fingerprint: note it in
  `docs/knowledge-map/decisions/platform.md`; CI runs EAS Build on merge.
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
  `features/workout`; they are required there, not for every new screen.
