# Agent Instructions — Tally

Read before every task. This file holds the global rules. `.claude/rules/` holds the procedure
of one area and loads with its files; `docs/knowledge-map/decisions/` holds product and design
decisions with their reasons; `.claude/agents/` holds the developer and reviewer procedure.
Three sources of truth, one question each: WHAT to build — the requirements
(`.handoff/prototype-v3/requirements.md`, the only source of requirements); how it looks and what
a tap does — the clickable prototype (`.handoff/prototype-v3/prototype.html`), which always says
the same as the requirements (`.claude/rules/prototype.md`); in what order and with what proof —
the development plan, with the acceptance rows of each step in `docs/acceptance.md`. The
prototype's code is never ported, copied or translated into the app (it computes statistics on
the page, keeps state in globals, reads `Date.now()`). How to build comes from this file and
`docs/knowledge-map/decisions/`, which add only what the requirements leave to the
implementation and link to them for the rest. A rule lives in exactly one of these files and the
others link to it; two files that disagree are a bug to report, never a choice.

Stack: pnpm monorepo — `packages/shared` (pure TS + Zod), `apps/mobile` (Expo, expo-router),
`supabase/` (migrations, RLS, views, Edge Functions). Branches and environments:
`decisions/platform.md`.

## 1. One source of truth: the same behaviour is never copied

**Every behaviour and every fact has exactly one hand-written owner.** Behaviour = logic, a
rule, a calculation, a validation, an ordering, a default, a mapping, a capability check, the
composition of a user intent. Fact = a literal, number, limit, list, enum, column set, type.
Every other place calls the owner, imports it, is generated from it, or is deleted: anything
that repeats is one shared function, `as const` union or constant. This holds across every
border: TS and SQL, phone and server, UI and command, screen and voice, production code and
test helpers, code, config and docs. Never copy, translate or re-implement an owner. **"A
mirror plus a test that keeps the two equal" is forbidden by name.** The only approved
exceptions are the "Allowed" rows of `docs/knowledge-map/decisions/deliberate-twins.md`; a new
one needs the author's approval first.

### Who owns what

- Command semantics (rules, field validation, order) → the shared appliers and Zod schemas in
  `packages/shared`, run on the phone.
- Access control and persisted integrity → Postgres, authoritatively
  (`.claude/rules/supabase.md`). A command may still refuse locally when its read model shows
  the violation (a second active workout); local validation never replaces the server's.
  Shared validation and SQL agree on common scalar and row-local domains.
- Statistics (what requirements 7 says the server counts, and «Лучший раз» of 3.2) → SQL; the
  phone computes none and shows none when requirements 7 «Без сети» says so (what it keeps:
  `decisions/offline.md`).
- Paid features come later (requirements 9). Access to them will be decided on the server (SQL)
  and the phone will ask one place. The first version builds no table or check for them, and
  nothing may assume that everything stays free in a way that would need rewriting.

### Finding the owner

Scope: every fact the change adds, changes or newly depends on; an unchanged dependency used as
before is out of scope. For each fact in scope:

1. Name it, the decision it carries, where that decision is consumed, and one plausible change
   to the decision that every consumer would have to follow.
2. Search with the forms that apply (a new fact may have no symbol or second consumer yet):
   existing symbols, domain synonyms, a distinctive literal, field tuple or predicate. Search
   every place that can consume it: `packages`, `apps`, `supabase` (migrations, functions,
   tests), `scripts`, `.github`, root config, docs, tests, fakes and the preview.
3. Reuse the existing owner of the shared decision, even when it covers only part of the task:
   call it, add a parameter, or extract the shared core.
4. **Separation test** for each close match: name the potentially shared decision and the
   outcome it controls at each site, then apply a plausible change to that decision itself (a
   change to an adapter or an unrelated part of either site proves nothing). If both sites must
   follow it, share that decision and keep their independent work local; if one outcome stays
   correct, they are separate. No shared decision found is never a reason to abstract
   unrelated work.

**Owner record**, made against the reviewed head SHA, one entry per fact in scope: fact →
queries run and the closest matches with paths (separations included; evidence that could not
be checked is marked unverified) → the owner and its consumers, or the separation: both sites,
their contracts, the change to the decision and why the other outcome stays correct.

**Placing an owner.** It sits at the narrowest boundary its actual consumers share; extract
around a common reason to change, never around equal text. Equal values that pass the
separation test are not duplicates: an independent protocol literal, a test example, a
structural number, an unrelated policy that happens to have the same value.

### Rules per kind of fact

- **Membership, keys, ranges, subsets:** derive them from the owner. A subset whose membership
  or order is a policy of its own is declared once in a typed registry; its consumers derive
  from that.
- **Literals and defaults:** import or derive an existing domain value even when an inline
  literal type-checks. Equal numbers share an owner only when the policy is shared.
- **Shapes and projections:** derive boundary types (`z.infer`), codecs, column lists and field
  extractors from the owner. A narrower projection declares its selection once; its builders
  and extractors share it.
- **Across runtimes** (TS and SQL, the app and an Edge Function): first remove the extra
  decision; then generate or derive it from the owner or the database catalog. A twin is asked
  for only when behaviour must execute twice, naming both enforcement points, what repeats,
  the proof and the removal trigger.
- **Config and CI:** one selector per environment, every consumer derives from it; shared
  checks run through the package script, never a re-typed list of steps.
- Tests, fakes and the preview: §6. SQL: `.claude/rules/supabase.md`. Docs: §7.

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

The user profile is one person with one phone (requirements 1). An account is open on one phone
at a time; moving it to another phone is a transfer that erases the old one
(`decisions/account.md`).

- Probability × harm for that profile decides whether a new mechanism is warranted. A likely
  case or data loss on one phone is handled now; a rare case with small harm becomes a line in
  "Known limitations" (the plan, "Simplification decisions"), not code; a rare case with severe
  harm can still need protection. Before adding a mechanism for a rare sync scenario, reproduce
  or measure it on a device when practical.
- Proceed with reversible, in-scope implementation choices. Ask the author first before
  changing acceptance, architecture, an approved exception or the migration / release
  contract, and before a new mechanism for a rare case (a migration, a payload field, a
  decision rule). Report unrelated existing debt and continue the independent work.
- No code, schema or table before the step that uses it; a shared owner that step needs is
  part of the step.
- A test is written only if the bug it catches can come back in normal work; the proof is
  proportional to the change (the area rules name the proofs that apply).
- Review priority: access isolation, single-phone data safety, build failure, new duplication.
  At most 2 full review rounds per step; after the second, the reviewer verifies only the
  focused fixes of the open blockers, not a full round (the sign-off: "Definition of done"); a
  third full round only for a P1 finding.

## 3. Invariants (violating one is a correctness bug)

- **No `Math.random()` / `Date.now()` in domain logic, seeds or fixtures:** ids and the clock
  are injected (`state-model.md`; the clock as `clock: () => Date`). All stored timestamps are
  UTC; `clientTs` orders commands and decides last-write-wins, nothing else.
- **Settle, don't hang:** every async path ends in success or an error-shaped value.
- **The phone erases user data only on the user's action or on the server's explicit account
  answer.** User actions: sign-out (when it is offered: requirements 8 «Выйти») and in-app
  account deletion (erases only after the server confirmed the deletion). Server answers: "this
  account moved to another phone" and "this account was deleted" erase the phone at once, unsent
  changes included (requirements 8 «Аккаунт»). Nothing else erases the phone: not an error, a
  timeout, an empty or partial read, or a missing row. Server errors retry; a refused change stays on the
  phone until the user decides.
- **Degradation is loud:** a cut capability asserts and reports; nothing silently clamps,
  guesses or falls back. Validation refuses, never clamps.
- **User-initiated domain changes go through `dispatch(command)`:** UI, notification and voice
  call the same command (vocabulary: `.claude/rules/commands.md`; mechanics:
  `state-model.md`). Sync, the sync-queue gestures and the account actions never dispatch:
  `decisions/offline.md`, `decisions/account.md`.
- **Undo instead of confirmation.** A destructive action applies at once and shows an "Undo"
  toast for `UNDO_WINDOW_MS` that dispatches the inverse command (the sync-queue exception:
  `decisions/offline.md`). Only the few big or irreversible actions listed in the requirements
  (section 1 «Общее»: owner decision, 8 Dec 2026) are preceded by a sheet that says what will
  happen; nothing else asks for confirmation. Account actions: `decisions/account.md`.
- **Secrets never enter the repo or the app:** service-role and model keys live only in Edge
  Function secrets. What the app ships is decided by `app.config.ts` (build) and
  `src/config/env.ts` (runtime); a new variable goes to `.env.example` and GitHub / EAS
  Secrets.
- **Account identifiers never enter the repo:** Supabase refs and org id, the Sentry org and
  the EAS project id live only in the environment; docs use placeholders; `pnpm ids:check`
  refuses them in tracked files.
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
  src/config/env.ts    the runtime reader of EXPO_PUBLIC_*
supabase/              migrations/ functions/ seed/ tests/
```

- `packages/shared` imports nothing from apps and no framework (react, react-native, expo-*,
  supabase).
- Feature A imports feature B only through `features/b/index.ts`. Promote to `src/lib` or
  `packages/shared` when a second consumer exists, not before.
- `@supabase/supabase-js` is imported only in `apps/mobile/src/lib/sync`.
- No default exports except where a tool loads one (expo-router screens, `app.config.ts`).
- What lint checks of this is `eslint.config.mjs`; the rest is the reviewer's.

## 5. Code shape

- ≤200 lines per file and ≤40 per function are review prompts: crossing one asks whether the
  unit has more than one reason to change. Split by responsibility (state → hook, pure
  calculation → `lib/`, sub-sections → child components, constants and types out), never by
  line count.
- One new entity = one file: one exported component or hook per file.
- No magic literals: name them (§1 table). `as const` objects + derived union, never TS `enum`.
- Files and folders `kebab-case`; components and types `PascalCase` (no `I` prefix); hooks
  `useXxx`; constants `SCREAMING_SNAKE_CASE`; booleans read as predicates. No `utils.ts` /
  `helpers.ts`: capability-named modules.
- TypeScript per `tsconfig.base.json`. No `any`; `unknown` at boundaries, narrowed by a schema.
  No non-null `!` without a comment proving the invariant. Explicit exported signatures;
  discriminated unions over optional-field soup; typed errors or a `Result` union, never
  `throw 'string'`, never an empty `catch`, no floating promises.

## 6. Tests

Behaviour, not implementation. `foo.ts` + `foo.test.ts` side by side (vitest). Tests reuse the
production constants, schemas and factories. Expected results are independent examples, never
computed with the implementation under test. Fakes replace I/O only and use the shared keys,
builders and fixtures; the preview uses the production command builder and decision helpers.
Wire-format and malformed-input tests may spell protocol values literally. Area proofs:
`.claude/rules/state-model.md`, `mobile-app.md`, `commands.md`.

## 7. Docs and the knowledge map

- Binding prose owns intent, rationale and compatibility promises. Current values, lists and
  implementation details are linked (file, constant, function), never restated; an acceptance
  example is labelled as one; an exact contract table readers need is generated.
- Global rules live here, area procedure in `.claude/rules/`, product and design decisions with
  their reasons in `docs/knowledge-map/decisions/` (binding only, never the story of a step:
  git log is the history). Other files refer to a section of this file by its heading.
- `KNOWLEDGE_MAP.md` indexes the decision files by topic, link and search terms only; read the
  topic's file before changing behaviour in that area, never all of them. A new, renamed or
  deleted decision file updates its index row and date in the same change (`pnpm map:check`).

## 8. Definition of done

- **Merge gate.** The orchestrator gives the developer and the reviewer an immutable base and head
  SHA (and the plan excerpt when the plan is external). Only the developer writes an owner record
  (§1), naming that head. The reviewer first searches the code for duplicates itself, without the
  developer's record, then checks that record against the code: an entry the code does not
  confirm, or a fact in scope the record misses, is a finding. The reviewer hands in findings only
  and records the final sign-off once every blocking finding is closed. That head is merged only
  with the final sign-off and with the repository checks (`pnpm check`, `pnpm format:check`)
  green at every commit of the range, each result with its SHA, from CI or a check job pinned to
  that SHA, and with CI (`.github/workflows/ci.yml`) green at that head. Evidence about what the
  files of a head contain is a command run on a clean checkout of that SHA or a command that
  reads the commit itself. Who pushes the step branch, and how and on whose word it is merged:
  `decisions/platform.md`, "Branches".
- The step's rows in `docs/acceptance.md` carry a date or a reason.
- A schema change: a migration in `supabase/migrations` and, for a table the phone stores, a
  local SQLite migration.
- A new dependency follows the policy in `docs/dependencies.md` (`pnpm deps:check`).
