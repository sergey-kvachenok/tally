---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/features/**'
  - 'apps/mobile/src/lib/voice/**'
  - 'apps/mobile/src/lib/notifications/**'
---

# Commands — one vocabulary for UI, notification and voice

The vocabulary is `packages/shared/src/commands/vocabulary.ts` (`COMMAND_KIND`); who must use
it: CLAUDE.md, "Invariants". Design decisions:
`docs/knowledge-map/decisions/commands.md`; what voice may call: `decisions/voice.md`.

**Add a command** (same change, all of it):

- its `kind` in `COMMAND_KIND`;
- a payload schema in `payloads/<kind>.ts`, registered in `COMMAND_PAYLOADS`; the
  discriminated union picks it up;
- `apply/apply-<kind>.ts` returning `ApplyResult`, pure, clock injected, registered in
  `APPLIERS`;
- for a gesture with "Undo", its inverse and a `DESCRIBERS` row (`describeCommand`). `APPLIERS` is
  keyed by `ImplementedKind`, so the type refuses a missing applier. A gesture whose toast says what
  no command knows gives the text itself instead (`DispatchOptions.message`; `decisions/commands.md`,
  "Describe before apply");
- tests of its apply, and of its inverse when it has one;
- grammar templates and fixtures in ru, en and pl for a command voice may call, once voice is built
  (`decisions/voice.md`).

**Rules.**

- Unknown payload keys are refused. A patch payload supplies no defaults: it changes only the
  fields it names. The values a new settings row starts with are owned by `DEFAULT_SETTINGS`
  (`packages/shared/src/model/user.ts`).
- **A payload needs no compatibility:** a command is neither stored nor sent
  (`decisions/commands.md`), so kinds and payloads change freely, a retired one goes in one change
  with its applier, and nothing is kept for an installed build. What stays compatible from the first
  install on is the migrations (`decisions/local-data.md`, "Migrations") and the file's format
  (`decisions/backup-file.md`, "The file").
