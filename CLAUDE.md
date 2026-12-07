# Agent Instructions — Tally

Read before every task. This file says HOW code is written; WHAT to build lives in the
requirements and the development plan, acceptance per slice in `docs/acceptance.md`. Area
rules in `.claude/rules/` load when you touch their files. Every rule lives in exactly one of
these files; two files that disagree are a bug to report, never a choice.

Stack: pnpm monorepo — `packages/shared` (pure TS + Zod), `apps/mobile` (Expo, expo-router),
`supabase/` (migrations, RLS, views, Edge Functions). Branches: `develop` → dev environment,
`main` → prod; work goes through PRs into `develop`.

## 1. One source of truth: the same behaviour is never copied

**Every behaviour and every fact has exactly one hand-written owner.** Behaviour = logic, a
rule, a calculation, a validation, an ordering, a default, a mapping. Fact = a literal, number,
limit, list, enum, column set, type. Every other place calls the owner, imports it, is
generated from it, or is deleted. This holds across every border: TS and SQL, phone and
server, UI and command, screen and voice, production code and test helpers, code and docs.
When something similar exists, extend or parameterise it; never copy, translate or
re-implement it. **"A mirror plus a test that keeps the two equal" is forbidden by name.** The
only twins allowed are listed with their reason in
`docs/knowledge-map/decisions/deliberate-twins.md`; a new one needs the author's approval and
a row there first.

Owners:

- Command rules, field validation and order → `packages/shared` (Zod schemas and appliers),
  run on the phone; the server writes the rows the phone computed.
- Statistics (e1RM, tonnage, rest overrun), entitlements and the trash purge → SQL; the phone
  shows their results and may show nothing offline.
- Database constraints are a safety net and never stricter than Zod.
- Docs and comments name the owner (file, constant, function) and never restate its value.

Find the owner before writing anything: `rg` the concept with 2–4 synonyms, `packages/shared`
first, and read the topic's decision file (`KNOWLEDGE_MAP.md`). If the closest match covers
most of the need, call it, add a parameter, or extract the shared core, in that order. Code
that only looks alike and has independent reasons to change may stay, with a one-line comment
saying why. `pnpm dup` (jscpd, threshold 0) catches copied text in `apps` and `packages`; it
cannot see a rule re-written in another language or layer — the reviewer question below can.

| What                                                                 | Home                                                                             |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Domain model, Zod schemas, command vocabulary and appliers           | `packages/shared/src/<domain>/`                                                  |
| Mobile-only pure logic                                               | `apps/mobile/src/features/<d>/lib/` or `apps/mobile/src/lib/`                    |
| Named literals: statuses, keys, limits, timeouts, meaningful numbers | the domain's `constants.ts`; app-wide → `packages/shared/src/model/constants.ts` |
| Shapes crossing a boundary: DB rows, commands, env, model output     | a Zod schema; the type is `z.infer`                                              |
| Test fixtures                                                        | factories in `packages/shared/src/testing/`                                      |

**Reviewer question, asked of every change:** "Does this change write a literal, list, default,
rule or column that already exists in another language, layer, doc or test — which copy is the
owner, and why is the other not imported, generated or deleted?"

## 2. How much to build

The user profile is one person with one phone; a second phone rarely, and online.

- Weigh every review finding and every new mechanism by probability × harm for that profile.
  Act now only on a likely case or on data loss on one phone; a rare case becomes a line in
  "Known limitations" (the plan, "Simplification decisions"), not code.
- A new mechanism for a rare case (a migration, a payload field, a decision rule) needs the
  author's approval before any code.
- No code, schema or table before the slice that uses it.
- A test is written only if the bug it catches can come back in normal work.
- At most 2 review rounds per step; a third only for a P1 finding.

## 3. Invariants (violating one is a correctness bug)

- **No `Math.random()` / `Date.now()` in domain logic, seeds or fixtures.** Ids come from
  dispatch's `newId` (the device id once, at first start); the clock is a parameter
  (`clock: () => Date`). All stored timestamps are UTC; `clientTs` orders commands and decides
  last-write-wins, nothing else.
- **Settle, don't hang:** every async path ends in success or an error-shaped value.
- **The phone never deletes user data because of a server answer;** server errors retry, rule
  refusals quarantine until the user decides.
- **Degradation is loud:** a cut capability asserts and reports; nothing silently clamps,
  guesses or falls back. Validation refuses, never clamps.
- **Every data change goes through `dispatch(command)`** (`.claude/rules/state-model.md`,
  `commands.md`); UI, notification and voice call the same command. The one exception: the
  sync-queue gestures (Retry, Discard and its Undo, Sign in again), `decisions/offline.md`.
- **No confirmation dialogs.** A destructive action applies at once and shows an "Undo" toast
  for `UNDO_WINDOW_MS` that dispatches the inverse command (a sync-queue Discard's Undo
  restores what it took instead). The only confirm round trip is `DeleteAccount`.
- **Secrets never enter the repo or the app.** Only `EXPO_PUBLIC_SUPABASE_URL` and the anon key
  ship; service-role and model keys live only in Edge Function secrets. A new variable goes to
  `.env.example` and GitHub / EAS Secrets.
- **Account identifiers never enter the repo:** Supabase refs and org id, the Sentry org and
  the EAS project id live only in the environment; docs use placeholders; `pnpm ids:check`
  refuses them in tracked files.
- **Authorization is RLS only** (`.claude/rules/supabase.md`); no role matrix in code. Screens
  never know plans or dates: from S10a the app asks one `can(feature)` over the entitlements
  SQL computed (not built yet).
- **Documentation and code comments are English;** user-facing strings live in the i18n
  catalogs. Russian appears only as data (catalogs, seed, fixtures, test inputs, quoted UI
  strings); `pnpm english:check` enforces it.

## 4. Structure and boundaries

```
packages/shared/src/   model/ commands/ stats/ i18n/ testing/
apps/mobile/
  app/                 expo-router screens only, thin
  src/features/<d>/    components/ hooks/ lib/ constants.ts index.ts
  src/lib/             app-wide non-domain code (store, db, sync, analytics, errors, i18n, theme, runtime, …)
  src/components/ui/   design-system components: no domain words
  src/config/env.ts    the only reader of EXPO_PUBLIC_*
supabase/              migrations/ functions/ seed/ tests/
```

- `packages/shared` imports nothing from apps and no framework (react, react-native, expo-*,
  supabase).
- Feature A imports feature B only through `features/b/index.ts`. Promote to `src/lib` or
  `packages/shared` when a second consumer exists, not before.
- `@supabase/supabase-js` is imported only in `apps/mobile/src/lib/sync`.
- No default exports except `apps/mobile/app/**` (expo-router needs them).
- Lint enforces these (`eslint-plugin-boundaries`, `no-restricted-imports`,
  `no-restricted-exports`); the supabase-js ban covers `app/`, `src/features/` and
  `src/components/` only, so the rest of `src/lib` is checked by review.

## 5. Code shape

- ≤200 lines per file, ≤40 lines per function. Crossing either means more than one
  responsibility: split by responsibility (state → hook, pure calculation → `lib/`,
  sub-sections → child components, constants and types out), never by line count. A
  legitimately large file (vocabulary, generated code, theme) carries a one-line reason.
- One new entity = one file: one exported component or hook per file.
- No magic literals: name them (§1 table). `as const` objects + derived union, never TS `enum`.
- Files and folders `kebab-case`; components and types `PascalCase` (no `I` prefix); hooks
  `useXxx`; constants `SCREAMING_SNAKE_CASE`; booleans read as predicates. No `utils.ts` /
  `helpers.ts`: capability-named modules.
- TypeScript per `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, …). No `any`; `unknown` at boundaries, narrowed by a schema. No
  non-null `!` without a comment proving the invariant. Explicit exported signatures;
  discriminated unions over optional-field soup; typed errors or a `Result` union, never
  `throw 'string'`, never an empty `catch`, no floating promises.

## 6. Tests

Behaviour, not implementation. `foo.ts` + `foo.test.ts` side by side (vitest). Reuse the
production constants, schemas and factories; a test never keeps its own copy of a rule (§1).
Area proofs: `.claude/rules/state-model.md`, `mobile-app.md`, `commands.md`.

## 7. Knowledge map

`KNOWLEDGE_MAP.md` indexes the decision files in `docs/knowledge-map/decisions/` (topic → file
→ binding rules → keywords); read the topic's file before changing behaviour in that area,
never all of them. Decision files hold binding rules and their "why" only, never the story of
a slice (git log is the history). A new, renamed or deleted decision file updates its index row
and the index date in the same change; `pnpm map:check` fails when the index and the folder
disagree or a cell exceeds 200 characters.

## 8. Definition of done

- The reviewer question (§1) has an honest answer for every change.
- `pnpm check && pnpm format:check` green on every commit (`check` = typecheck, lint, test,
  dup, map:check, english:check, ids:check); CI green (also gitleaks, osv-scanner, Semgrep).
- The slice's rows in `docs/acceptance.md` carry a date or a reason.
- A schema change: a migration in `supabase/migrations` and, for a table the phone stores, a
  local SQLite migration.
- A new dependency follows `decisions/platform.md` (dependency policy, `pnpm deps:check`).
