# Decisions — commands

Binding rules of the command vocabulary. What each gesture does: the requirements; command
names, inverses and voice flags: `packages/shared/src/commands/vocabulary.ts` (`COMMAND_SPECS`).
This file holds only what the requirements leave to the implementation; a step that adds a
command adds its rules here. History lives in git log, never here.

Target per the requirements; the code does not have this yet: remove keeping done sets
(`packages/shared/src/commands/apply/apply-remove-exercise.ts` deletes the card with all its
sets). Until its step lands an agent keeps the old behaviour working and extends none of it.

- **Envelope.** The phone's command is `commandEnvelopeSchema` plus the kind's payload
  (`packages/shared/src/commands/envelope.ts`) and the `changes` its shared applier wrote
  (`offline.md`, "Row changes"). All entity ids are client UUID v4 inside the payload, so a
  command applies identically on the phone and on the server without waiting for a response.
- **Idempotency.** `command_log(command_id)` forever. Same id, kind and payload again → its
  stored result with `duplicate: true`, nothing written; same id, different kind or payload →
  `command_id_reused`, not logged. `changes` are stored with the envelope but never compared.
- **Inverse = undo** (CLAUDE.md, "Invariants"). The applier returns the inverse with its
  changes; it restores every domain field (a restore carries the full rows; same-kind inverses
  carry the previous values of exactly the patched fields); only clocks move forward.
- **Inverse carries kind + payload only.** Dispatch completes it (`withEnvelope`) with a fresh
  `commandId`, a new `clientTs` and the undoing gesture's device, source and priority.
- **Apply seam.** An applier is pure: `(ReadModel, Command, clock) → ApplyResult`, reading
  only through `ReadModel` and writing only `RowChange[]` (camelCase rows, `TABLE_NAME`). The
  phone's SQLite writer and `createMemoryModel` consume the same list with `mergeRowChange`
  (LWW rule: `data-model.md`). Children are deleted explicitly, never by relying on cascades.
- **Unimplemented kinds.** A vocabulary kind not registered yet (`.claude/rules/commands.md`,
  "Add a command") parses only as `commandEnvelopeSchema` and is refused
  `kind_not_implemented` by apply and describe.
- **Describe before apply.** `describeCommand(command, model)` reads the model the command is
  about to change (a deleted set is gone afterwards) and returns an i18n key + params.
- **Voice flag:** `voice.md`.
- **Local commands** (`local: true` in `COMMAND_SPECS`) go through `dispatch` but never to the
  outbox and have no SQL side (`SERVER_KINDS` = implemented minus local). Their state lives in
  phone-only tables (`PHONE_ONLY_TABLES`), so it survives a restart; they have no inverse.
- **Cards stay at positions 0..n-1.** A card entering at p moves the cards at or after p down
  by one, a card leaving p moves the cards after it up by one; `ReorderExercise` names every
  card once. So adding and removing a card are exact inverses.
- **Restore = the same create command.** A create carries the whole entity (a card with its
  sets as rows), so the inverse of its delete restores it exactly, with its own ids and place.
  A create that is not destructive (a new library row) has no inverse.
- **Replace and remove keep done sets.** A card with done sets is never deleted by replace or
  remove: its done sets go to history as that exercise's (requirements 5.5). The gesture is one
  command or one gesture group with one "Undo".
- **Order ties break by id.** Cards on one position are ordered by id in binary order in the
  memory model, SQLite and Postgres alike.
- **One user's batches never interleave.** `apply_commands` takes a transaction advisory lock
  per user before applying, so counts and shifts of two batches (a resend racing a send) cannot
  cross.
- **One envelope, never refused for its size.** Both sides weigh an envelope alike: the UTF-8
  bytes of its jsonb text (`octet_length(c::text)`; the phone prints JSON the same way,
  `jsonbText`). The server stores an envelope up to `MAX_ENVELOPE_BYTES`
  (`cmd_max_envelope_bytes`); the phone lets a command or an "Undo" weigh at most
  `ENVELOPE_BUDGET_BYTES` (the cap less `ENVELOPE_MARGIN_BYTES` for an undo's own source and
  priority) and checks it in dispatch before the local apply: a larger command is refused
  (`too_large`) and reported; an "Undo" that does not fit is not offered (the toast shows the
  message without it) and reported. Text a payload carries is storable (`textSchema`: no NUL,
  no lone surrogate, which Postgres refuses for the whole call); validation refuses it, never
  cleans it.
- **Library row and catalog.** A command naming an unknown catalog exercise is refused
  (`catalog_exercise_not_found`) on both sides: the read model answers `hasCatalogExercise`
  from the phone's catalog copy.
