# Agent Instructions — Tally

Read before every task. These rules override general framework knowledge and govern HOW code
is written. Area invariants live in `.claude/rules/` and load when you touch matching files.
Product decisions (WHAT to build) live in the requirements and the development plan; this file
never restates them. Acceptance criteria per slice: `docs/acceptance.md`.

Stack: pnpm monorepo — `packages/shared` (pure TS + Zod), `apps/mobile` (Expo, expo-router),
`supabase/` (migrations, RLS, views, Edge Functions). Branches: `develop` → dev environment,
`main` → prod. Work through PRs into `develop`; merging `develop` → `main` is a release.

---

## 0. Non-negotiables

1. **Never duplicate code.** If a function, type, constant, hook, or component exists — import
   it. If something similar exists, extend or parameterise it; never copy-paste-tweak.
2. **Search before you write.** Every new symbol requires the reuse check (§2) first.
3. **One new entity = one new file.** Component, hook, schema, domain type, theme: its own file.
4. **200-line soft cap per file; ~40-line soft cap per function.** Crossing either means more
   than one responsibility — split by responsibility (§5), never by line count.
5. **Constants, enums, types live in domain-level shared files** (§6) — never inline.
6. **Workspace boundaries are law** (§4): `packages/shared` imports nothing from apps and no
   framework; features talk to each other only through `index.ts` barrels.
7. **Keep `KNOWLEDGE_MAP.md` current** — every new/renamed/deleted decision file is indexed in
   the same change (§3).
8. **Every data change is a command** (`.claude/rules/commands.md`). UI, notification and voice
   call the same vocabulary entry; a gesture that writes without a command is a defect.
   Except the sync-queue gestures (Retry, Discard and its Undo, Sign in again): they change
   the queue and server copies, never enter the outbox, and write only through the sync write
   helpers (`decisions/offline.md`).
9. **All documentation and code comments are in English; user-facing strings live in i18n
   catalogs.** Russian appears only as data (catalogs, seed, grammar, fixtures, test inputs,
   quoted UI strings); `pnpm english:check` (part of `pnpm check`) enforces it.

## 1. Project invariants (violating these is a correctness bug)

- **No `Math.random()` / `Date.now()` in domain logic, seeds or fixtures.** UUIDs are created
  only in `dispatch`; the clock is a parameter (`clock: () => Date`). All stored timestamps are
  UTC; `clientTs` orders commands and decides last-write-wins, nothing else.
- **Settle, don't hang:** every async path ends in success or an error-shaped value.
- **The phone never deletes user data because of a server answer;** server errors retry, rule
  refusals quarantine until the user decides.
- **Degradation is loud:** a cut capability asserts and reports; nothing silently clamps,
  guesses, or falls back. Validation refuses, never clamps.
- **No confirmation dialogs.** Every destructive action applies at once and shows a 5-second
  "Undo" toast (`UNDO_WINDOW_MS`) that dispatches the inverse command (the Undo of a
  sync-queue Discard restores what it took instead, `decisions/offline.md`). The only
  confirm round trip in the app is `DeleteAccount`.
- **Secrets never enter the repo or the app.** Only `EXPO_PUBLIC_SUPABASE_URL` and the anon key
  ship; service-role and model keys live only in Edge Functions. New variable → `.env.example`
  - GitHub Secrets / EAS Secrets. `process.env` is read only in `apps/mobile/src/config/env.ts`.
- **Account identifiers never enter the repo:** Supabase refs and org id, the Sentry org and
  the EAS project id live only in the environment (repository variables, EAS, local env), docs
  use placeholders, and `pnpm ids:check` (part of `pnpm check`) refuses them in tracked files.
- **RLS is the only authorization.** No role matrix in code; feature rights are `can(feature)`
  in `packages/shared/src/entitlements` (S10a). Screens never know plans or dates.

| Rule file        | Covers                                                                                | Loads for                                                         |
| ---------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `mobile-app.md`  | thin screens, expo-router only, tokens only, data via hooks, supabase-js only in sync | `apps/mobile/**`                                                  |
| `supabase.md`    | normalized schema, RLS-only authorization, thin Edge Functions, SQL holds invariants  | `supabase/**`                                                     |
| `state-model.md` | `dispatch(command)` is the one mutation point, gesture-frequency writes, convergence  | `packages/shared/src/commands/**`, `apps/mobile/src/lib/store/**` |
| `commands.md`    | one vocabulary for UI, notification and voice; inverse, describe, voice flag          | `packages/shared/src/commands/**`, `apps/mobile/src/features/**`  |

## 2. Reuse-first protocol (run before writing any new code)

1. Grep the workspace for the concept with 2–4 synonyms, `packages/shared` first:
   ```bash
   rg -n "oneRepMax|e1rm|estimatedMax" packages apps supabase
   ```
2. The change touches a decision topic (`KNOWLEDGE_MAP.md`)? Read that topic's file in
   `docs/knowledge-map/decisions/` — never all of them.
3. Inspect the closest match. ≥70% of the need → call as-is, add a parameter, or extract the
   shared core — in that order.
4. Only if nothing matches: a new file in the correct layer (§4), correct name (§7).

**Rule of two:** the moment the same or very similar logic would exist in two places, extract.
The only permitted duplication is coincidental similarity with independent reasons to evolve,
marked by a one-line comment saying why.

| Duplicated thing                                                          | Correct home                                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Domain model, Zod schemas, command vocabulary, pure calculations, grammar | `packages/shared/src/<domain>/`                                          |
| Mobile-only pure logic                                                    | `apps/mobile/src/features/<domain>/lib/` or `apps/mobile/src/lib/`       |
| React state logic                                                         | a hook (one hook per file)                                               |
| Markup + styling                                                          | a component (`features/<d>/components/` or `components/ui/`)             |
| Literal strings, keys, statuses, routes, limits                           | domain `constants.ts`; global → `packages/shared/src/model/constants.ts` |
| Object shapes crossing a boundary                                         | Zod schema, type via `z.infer`                                           |
| Colours, fonts, radii, sizes                                              | `apps/mobile/src/lib/theme/` only                                        |
| Test fixtures                                                             | factories in `packages/shared/src/testing/`                              |
| SQL formulas (e1RM, tonnage)                                              | same constants as `packages/shared/src/stats`; a test asserts equality   |

## 3. Knowledge map (`KNOWLEDGE_MAP.md`)

Index of decisions only (topic → file → binding rules → keywords). Binding rules and their
"why" live in `docs/knowledge-map/decisions/<topic>.md`; read the topic's file before changing
behaviour in that area. There is no table of symbols: code search (§2) finds reusable code and
`pnpm dup` catches duplicates. A new, renamed or deleted decision file updates its index row in
the same change; bump the date in the index. `pnpm map:check` fails when the index and the
files disagree or an index cell exceeds 200 chars. No change log — git log is the history.
Decision files hold BINDING rules only, never the story of how a slice landed.

## 4. Workspace structure and boundaries

```
packages/shared/src/   model/ commands/ progression/ stats/ entitlements/ i18n/ testing/
apps/mobile/
  app/                 expo-router screens only; THIN (compose, read params, delegate); the only
                       place with `export default`
  src/features/<d>/    components/ hooks/ lib/ constants.ts index.ts
  src/lib/             app-wide non-domain code: store, db, sync, notifications, voice, theme, i18n
  src/components/ui/   design-system components: zero domain words, tokens only
  src/config/env.ts    the only reader of EXPO_PUBLIC_*
supabase/              migrations/ functions/ seed/ tests/
```

- `packages/shared` imports nothing from apps and no framework (no react, react-native, expo-*).
- Feature A imports feature B only through `features/b/index.ts`. Promote to `src/lib` or
  `packages/shared` when both consumers exist, not before.
- `supabase-js` is imported only in `apps/mobile/src/lib/sync`. Screens read from the store /
  SQLite through feature hooks.
- Enforced by `eslint-plugin-boundaries`, `no-restricted-imports`, `no-restricted-exports`,
  a `no-restricted-syntax` ban on hex colours and font names outside `src/lib/theme/`, and
  `jscpd` (`pnpm dup`, threshold 0).

## 5. File and function size

≤200 lines/file, ≤40 lines/function. Split by responsibility: state → hook; pure calc → `lib/`;
sub-sections → child components; constants/types out. Never split just to satisfy the number.
A legitimately large file (vocabulary, generated code, theme) stays with a one-line reason.
One exported component per file; one hook per file.

## 6. Constants, enums, types

- No magic literals: statuses, routes, keys, limits, timeouts, meaningful numbers are named.
- `as const` objects + derived union, never TS `enum`.
- Boundary shapes (DB rows, commands, env, model output) are Zod schemas; type = `z.infer`.
- Screen paths exist only in `packages/shared/src/model/app-routes.ts`.
- Numeric design values exist only in `apps/mobile/src/lib/theme/tokens.ts`; a theme is one
  file in `themes/` of shape `ThemeTokens` (the type refuses a missing field).

## 7. Naming

Files/folders `kebab-case`; components `PascalCase`; hooks `useXxx`; constants
`SCREAMING_SNAKE_CASE`; types `PascalCase` (no `I` prefix). Booleans read as predicates.
No `utils.ts` / `helpers.ts`. **No default exports** except `apps/mobile/app/**`.

## 8. TypeScript

`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`,
`noUnusedParameters`, `verbatimModuleSyntax` (`tsconfig.base.json`). No `any`; `unknown` at
boundaries narrowed by schema. No non-null `!` without a comment proving the invariant.
Explicit exported signatures. Discriminated unions over optional-field soup. Typed errors or a
`Result` union; never `throw 'string'`, never empty `catch`. No floating promises.

## 9. Testing

Behaviour, not implementation. Colocate `foo.ts` + `foo.test.ts` (vitest). Reuse production
constants, schemas and factories. Every command: apply + inverse + idempotency case; every
voice-enabled command: grammar fixtures in ru/en/pl. `testID` on every interactive element.
Live-model runs are recorded (`docs/ai-native/eval-prompts.md`), never asserted in CI.

## 10. Definition of done (every slice)

- [ ] Reuse search ran; no near-duplicate left unextracted
- [ ] New entities in own, correctly-located files; no boundary violations
- [ ] No file >200 lines / function >40 lines without a stated reason
- [ ] No magic literals; boundary types inferred from Zod; no hex or font name outside theme
- [ ] Invariants (§1 and the area rule file) untouched
- [ ] Every new UI operation is a vocabulary command: kind, apply, inverse, describe, voice flag;
      until the client sends `changes`, its SQL `apply_<kind>` too, none after the client switch
      (rule: `.claude/rules/commands.md`);
      voice-enabled → grammar + fixtures in three languages
- [ ] Convergence and idempotency tests pass; every destructive action has "Undo"
- [ ] Strings through i18n keys (ru/en/pl); no abbreviations in the UI
- [ ] Interactive elements: `testID`, ≥48 dp (actions ≥56 dp), TalkBack label, `trackTap`
- [ ] New/renamed/deleted decision file indexed in `KNOWLEDGE_MAP.md`, `pnpm map:check` passes
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm dup` green; CI (gitleaks, osv-scanner,
      Semgrep, pgTAP if schema changed) green
- [ ] New dependency: MIT/Apache/BSD, release ≤6 months, TS types, row in `docs/dependencies.md`
- [ ] Schema change → migration in `supabase/migrations` (normalized), SQLite migration
- [ ] Native module added → fingerprint changes, EAS Build ran, note in `decisions/platform.md`
- [ ] Every new or changed screen checked in 4 themes × 2 modes; contrast ≥4.5:1
- [ ] Every new command: query-count case green; the workout screen: render-count, query-count
      and leak tests green (`.claude/rules/state-model.md`, `mobile-app.md`); hot-path time
      budget measured by hand after the slice (`pnpm --filter @tally/mobile perf`, not a gate)

## 11. Anti-patterns (reject on sight)

| Anti-pattern                                        | Instead                                          |
| --------------------------------------------------- | ------------------------------------------------ |
| Copy a component, edit two lines                    | Extract, parameterise via props                  |
| Growing `utils.ts`                                  | Capability-named `lib/` modules                  |
| Inline `'active'` string checks                     | Domain constants union                           |
| Business logic in a screen file or an Edge Function | `packages/shared`; the function is a thin router |
| Direct store / SQLite write outside `dispatch`      | A vocabulary command                             |
| A "Are you sure?" dialog                            | Apply + 5-second "Undo"                          |
| Hex colour or font name in a component              | `useTheme()` tokens                              |
| Hand-written type duplicating a Zod schema          | `z.infer`                                        |
| Second supabase client / logger / clock             | The existing one                                 |
| Deep import into another feature                    | Barrel import, or promote                        |
| New helper written before searching the code        | `rg` with synonyms, `packages/shared` first (§2) |
| Slice chronicle in a decision file                  | Git log                                          |
