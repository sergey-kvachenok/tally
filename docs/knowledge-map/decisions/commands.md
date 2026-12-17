# Decisions — commands

Binding rules of the command vocabulary. What each gesture does: the requirements; command
names: `packages/shared/src/commands/vocabulary.ts` (`COMMAND_KIND`); each command's inverse:
its applier.
This file holds only what the requirements leave to the implementation; a step that adds a
command adds its rules here. History lives in git log, never here. The server side named here
(`apply_commands`, `command_log`) is the target step 2b builds (`offline.md`).

- **Envelope.** The phone's command is `commandEnvelopeSchema` plus the kind's payload
  (`packages/shared/src/commands/envelope.ts`) and the `changes` its shared applier wrote
  (`offline.md`, "Row changes"). All entity ids are client UUID v4 inside the payload, so a
  command applies identically on the phone and on the server without waiting for a response.
  A cap on the stored envelope's size, if the server write path sets one, applies to the whole
  envelope, `changes` included, and is the server's alone: the phone keeps no copy of it.
- **Idempotency.** `command_log(command_id)` forever. Same id, kind and payload again → its
  stored result with `duplicate: true`, nothing written; same id, different kind or payload →
  `command_id_reused`, not logged. `changes` are stored with the envelope but never compared.
- **Inverse = undo** (CLAUDE.md, "Invariants"). The applier returns the inverse with its
  changes; it restores every domain field (a restore carries the full rows; same-kind inverses
  carry the previous values of exactly the patched fields); only clocks move forward.
- **Inverse carries kind + payload only.** Dispatch completes it (`withEnvelope`) with a fresh
  `commandId`, a new `clientTs` and the undoing gesture's device and source.
- **Apply seam.** An applier is pure: `(ReadModel, Command, clock) → ApplyResult`, reading
  only through `ReadModel` and writing only `RowChange[]` (camelCase rows, `TABLE_NAME`). The
  phone's SQLite writer and `createMemoryModel` consume the same list with `mergeRowChange`
  (LWW rule: `data-model.md`). Children are deleted explicitly, never by relying on cascades.
- **Describe before apply.** `describeCommand(command, model)` reads the model the command is
  about to change (a deleted set is gone afterwards) and returns an i18n key + params.
- **Voice flag:** `voice.md`.
- **Local commands** go through `dispatch` but never to the outbox and have no SQL side. Their
  state lives in phone-only tables, so it survives a restart; they have no inverse. The
  vocabulary has none now.
- **Cards stay at positions 0..n-1.** A card entering at p moves the cards at or after p down
  by one, a card leaving p moves the cards after it up by one; a reorder names every
  card once. So adding and removing a card are exact inverses.
- **Restore = the same create command.** A create carries the whole entity (a card with its
  sets as rows), so the inverse of its delete restores it exactly, with its own ids and place.
  A create that is not destructive (a new own exercise) has no inverse.
- **Replace and remove keep done sets.** A card with done sets is never deleted by replace or
  remove: its done sets go to history as that exercise's (requirements 5.5). The gesture is one
  command or one gesture group with one "Undo".
- **Order ties break by id.** Cards on one position are ordered by id in binary order on the
  phone and in Postgres alike.
- **One user's batches never interleave.** `apply_commands` takes a transaction advisory lock
  per user before applying, so counts and shifts of two batches (a resend racing a send) cannot
  cross.
- **Storable text.** Text a payload carries is storable (`textSchema`: no NUL, no lone
  surrogate, which Postgres refuses for the whole call); validation refuses it, never cleans
  it.
- **Catalog references.** How a set and a program workout name a catalog exercise:
  `data-model.md`, "A catalog exercise is referred to directly". A command naming an unknown
  catalog entry must be refused on both sides: on the phone against its catalog copy, on the
  server against the catalog.
