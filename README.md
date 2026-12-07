# Tally

A strength-training log: log sets with one tap or by voice, a rest timer on the lock
screen, programs and progress. React Native / Expo + Supabase, Android first.

## Structure

```
packages/shared/   contract: model, Zod schemas, command vocabulary, pure calculations, i18n keys (ru/en/pl)
apps/mobile/       Expo app: expo-router (tabs Today · Program · Library · Progress),
                   themes Chalk / Clay / Steel / Night via tokens, env via Zod
supabase/          migrations, RLS, Edge Functions, seed, schema tests (PGlite)
docs/              setup.md (the author's manual steps), dependencies.md, acceptance.md, knowledge-map/, ai-native/
.claude/rules/     invariants by area; CLAUDE.md — code rules
.github/           CI on PR, deploy of dev (develop) and prod (main), Dependabot
```

Two environments on one phone: "Tally Dev" (`app.tally.dev`, update channel `dev`, Supabase
project dev) and "Tally" (`app.tally`, channel `prod`, project prod). Branches: `develop` → dev,
`main` → prod.

## Getting started

```bash
pnpm install
cp .env.example .env          # URL and anon key of the dev project
pnpm check                    # the standard local suite (package.json); CI adds format and dependency checks
pnpm mobile:start             # Metro for the dev build on the phone
```

The dev build is installed once: `eas build --profile development --platform android` (see
`docs/setup.md`). Expo Go does not work — there are native modules.

## Rules

`CLAUDE.md` — how code is written (reuse-first, package boundaries, commands instead of direct
writes, tokens instead of colours). `KNOWLEDGE_MAP.md` — the index of binding decisions.
