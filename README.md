# Tally

A strength-training log for one phone, built step by step: workouts, programs and progress. React
Native / Expo, Android first. The data lives in SQLite on the phone; the app works without a network
and without an account.

## Structure

```
packages/shared/   contract: model, Zod schemas, command vocabulary and appliers, the exercise
                   catalog, i18n keys (ru/en/pl)
apps/mobile/       Expo app: expo-router (tabs Today · Program · Library · Progress · Settings),
                   themes Chalk / Clay / Steel / Night via tokens, env via Zod
supabase/          the old server, frozen; step 2 of the plan removes it
docs/              setup.md (the author's manual steps), dependencies.md, acceptance.md, knowledge-map/, ai-native/
.claude/rules/     invariants by area; CLAUDE.md — code rules
.github/           CI on PR, deploy workflows for dev (develop) and prod (main), Dependabot
```

Two environments on one phone: "Tally Dev" (`app.tally.dev`, update channel `dev`) and "Tally"
(`app.tally`, channel `prod`). Branches: `develop` → dev, `main` → prod.

## Getting started

```bash
pnpm install
cp .env.example .env          # the variables the app reads; the file names each
pnpm check                    # the standard local suite (package.json); CI adds format and dependency checks
pnpm mobile:start             # Metro for the dev build on the phone
```

The dev build is installed once: `eas build --profile development --platform android` (see
`docs/setup.md`). Expo Go does not work — there are native modules.

## Rules

`CLAUDE.md` — how code is written (reuse-first, package boundaries, commands instead of direct
writes, tokens instead of colours). `KNOWLEDGE_MAP.md` — the index of binding decisions.
