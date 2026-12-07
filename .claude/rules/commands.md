---
paths:
  - 'packages/shared/src/commands/**'
  - 'apps/mobile/src/features/**'
  - 'apps/mobile/src/lib/voice/**'
  - 'apps/mobile/src/lib/notifications/**'
  - 'supabase/functions/**'
---

# Commands — one vocabulary for UI, notification and voice

Every data change is a command of the vocabulary in
`packages/shared/src/commands/vocabulary.ts`. The screen, the lock-screen notification and
the voice assistant all call the same `dispatch(command)`; there is no second path and no
"tools". The model and the grammar emit commands of this vocabulary only ("commands, not
content"); the same Zod schema is the model's JSON output format.

**Trigger.** Any new or changed gesture, button, menu item, notification action or voice phrase
that changes data. Before writing it, run
`rg -n "<concept>" packages/shared/src/commands`.

**Add a command** (same change, all of it):

- its `kind` in `COMMAND_KIND` and flags in `COMMAND_SPECS` (`voice`, `local`, `inverse`, `telemetry`);
- a payload schema in `payloads/<kind>.ts`, registered in `COMMAND_PAYLOADS`; the
  discriminated union picks it up;
- `apply-<kind>.ts` returning `ApplyResult` (`{ ok, changes, inverse? }`), pure, clock
  injected, registered in `APPLIERS`;
- a `DESCRIBERS` row (`describeCommand`) — the text of the "Undo" toast and of the toast after a voice
  command;
- `voice: true` → grammar templates in `grammar/{ru,en,pl}.ts` and fixtures in
  `grammar/fixtures/*.json` for all three languages;
- the server side (this bullet is the one owner of the rule): until the client sends
  `changes` (the client-switch task), a new command still needs its SQL `apply_<kind>`; after
  that switch none is written, the server applies the command's row changes
  (`apply_row_changes`).

**Rules.**

- A command without an inverse is never available to voice (`voice: false`); the grammar and
  the model never produce it and `voice_intent` refuses it with `voice_forbidden`.
- Voice commands are dry-run first: Zod, then the applier on a copy, then `dispatch`.
- `source` (`ui` / `notification` / `voice`) is recorded in `command_log`; the only
  "assistant mark" is that column.
- Destructive = inverse + 5-second "Undo". The one confirm round trip is `DeleteAccount`.
- Validation refuses, never clamps; unknown keys are refused; defaults are the app's defaults.
- Payload and schema changes are additive only (expand → contract): a new field is optional
  first; a field is removed only after no client sends it and no outbox can still hold it
  (strict keys would refuse such a command). Never drop a field in the same release that
  stops sending it.
- Remove a capability → remove its command, applier and grammar (and its legacy SQL
  `apply_<kind>`, if it still has one) in the same change. Never keep a command "for compatibility".
- Live-model accuracy on the grammar fixtures is recorded in `docs/ai-native/eval-prompts.md`,
  never asserted in CI; the grammar itself is asserted.
