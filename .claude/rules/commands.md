---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/features/**'
  - 'apps/mobile/src/lib/voice/**'
  - 'apps/mobile/src/lib/notifications/**'
  - 'supabase/functions/**'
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
- grammar templates and fixtures in ru, en and pl for a command voice may call, once voice is
  built (`decisions/voice.md`);
- no server code of its own: it reaches the server only as row changes (`decisions/offline.md`,
  "Row changes").

**Rules.**

- `source` (`COMMAND_SOURCE`) is recorded in `command_log`, the server's log
  (`decisions/offline.md`, "Server dispatcher"); the only "assistant mark" is that column.
- Unknown payload keys are refused. A patch payload supplies no defaults: it changes only the
  fields it names. The values a new settings row starts with are owned by `DEFAULT_SETTINGS`
  (`packages/shared/src/model/user.ts`).
- **Compatibility starts at the first install** (what counts and whether it happened:
  `decisions/platform.md`, "First install"). Before it, payloads, kinds and schemas change freely and nothing is kept for
  compatibility. From it on:
  - payload and schema changes are additive only (expand → contract): a new field is optional
    first; a field is removed only after no installed build sends it and no outbox can still
    hold it (strict keys would refuse such a command). Never drop a field in the same release
    that stops sending it;
  - a capability is retired in two steps. First stop offering it (screen, notification,
    grammar). Its command and applier keep processing installed builds and queued envelopes
    until a task proves them drained, upgraded or explicitly retired; then the command, its
    applier and its grammar go in one change.
