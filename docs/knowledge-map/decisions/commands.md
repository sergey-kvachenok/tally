# Decisions — commands

Binding rules of the command vocabulary. Design authority: plan §5 and
`docs/ai-native/capability-register.md`. History lives in git log, never here.

- **One vocabulary, three callers.** UI, lock-screen notification and voice dispatch the same
  command kinds; no separate "tool" layer exists.
- **Envelope.** `{ commandId, kind, clientTs, deviceId, source, priority, payload }`. All
  entity ids are client UUID v4 inside the payload, so a command applies identically on the
  phone and on the server without waiting for a response.
- **Idempotency.** `command_log(command_id)` forever. Same id, kind and payload again → its
  stored result with `duplicate: true`, nothing written; same id, different kind or payload →
  `command_id_reused`.
- **Inverse = undo.** `applyCommand` returns `{ ok, changes, inverse? }`; the toast dispatches
  the inverse within `UNDO_WINDOW_MS`. No confirmation dialogs except `DeleteAccount`. The
  inverse restores every domain field (RestoreSet carries the full row; same-kind inverses
  carry the previous values of exactly the patched fields); only clocks move forward.
- **Inverse carries kind + payload only.** Dispatch completes it (`withEnvelope`) with a fresh
  `commandId`, a new `clientTs` and the undoing gesture's device, source and priority.
- **Apply seam.** An applier is pure: `(ReadModel, Command, clock) → ApplyResult`, reading
  only through `ReadModel` and writing only `RowChange[]` (camelCase rows, `TABLE_NAME`). The
  phone's SQLite writer, `createMemoryModel` and the server convergence suite consume the
  same list with `mergeRowChange` (LWW rule: `decisions/offline.md`). Children are deleted
  explicitly, never by relying on cascades.
- **Typed union from one registry.** `COMMAND_PAYLOADS` → `knownCommandSchema`; a kind joins
  by a payload file, an applier file and one row each in `COMMAND_PAYLOADS`, `APPLIERS`,
  `DESCRIBERS` (mapped types refuse a missing row). A vocabulary kind without them parses only
  as `commandEnvelopeSchema` and is refused `kind_not_implemented` by apply and describe.
- **Describe before apply.** `describeCommand(command, model)` reads the model the command is
  about to change (a deleted set is gone afterwards) and returns an i18n key + params.
- **Voice flag.** `voice: true` only when an inverse exists (or the command is local). The
  grammar and the model emit vocabulary commands only; anything else is `unclear` / `offtopic`.
- **Local commands** (`SetDraft`, `ActivateRow`, `SkipRest`) go through `dispatch` but never
  to the outbox and have no SQL applier (`SERVER_KINDS` = implemented minus local). Their
  state lives in phone-only tables (`PHONE_ONLY_TABLES`: `workout_drafts`, one row per
  workout), so a draft survives a restart; they have no inverse.
- **Cards stay at positions 0..n-1.** A card entering at p moves the cards at or after p down
  by one, a card leaving p moves the cards after it up by one; `ReorderExercise` names every
  card once. So `AddExercise` and `RemoveExercise` are exact inverses.
- **Restore = the same create command.** `AddExercise` carries the whole card (fields, sets as
  rows, card note), so the inverse of `RemoveExercise` restores it exactly; `AddNote` carries
  the whole note for `DeleteNote`. A create that is not destructive (`UpsertExercise` of a new
  row) has no inverse.
- **Replace keeps the first exercise.** `replacedFromExerciseId` holds the exercise the card
  first had and clears when the card returns to it; a card with done sets is never replaced.
- **Low priority** (`LogUiEvent`, `LogVoiceTurn`) is sent after normal commands and never
  shows the offline indicator.
- **`RedeemPromo`** runs synchronously through an Edge Function, needs network, bypasses the
  outbox.
