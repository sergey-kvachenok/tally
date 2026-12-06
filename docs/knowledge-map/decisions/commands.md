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
  first had and clears when the card returns to it. Running workout: the payload's sets
  replace the card's, and a card with done sets is refused (`workout_exercise_has_done_sets`):
  the screen instead adds a card right after it (AddExercise) and marks its pending sets not
  done (MarkSetsNotDone), under one toast. Finished workout (fixing history): the card keeps
  every set and only changes its exercise (`sets` must be empty); the exercise itself is
  never renamed.
- **Offline work of a second device merges, never refused** (ClaimWorkout: the previous
  device's unsent commands still apply). AddExercise clamps its position to the end
  (`min(position, n)`), the other cards shift. ReorderExercise orders the cards it names that
  the workout has, ignores unknown ids and keeps the cards it does not name after them in
  their own order. UpsertExercise of a catalog exercise the account already has a live row
  for creates the new row merged into the live one (`merged_into`, one live row per catalog
  exercise: partial unique index); every card naming the merged id (AddExercise,
  ReplaceExercise, replacedFrom) lands on the live row, and an edit of the merged row edits
  the live one. The phone that made the merged row gets the server's rows by the table pull
  once its outbox drained (the card rows carry the live exercise, the merged row its
  `merged_into`); nothing is refused, so nothing needs repair. Merges follow one hop.
- **EditWorkout** carries `startedAt`, `finishedAt`, `displayUnit`; no `note` (the workout
  note is a notes row: AddNote / EditNote / DeleteNote with no card); `templateId` arrives
  with S6.
- **A skipped card at the end of the feed** is a sort of the screen; SkipExercise never moves
  its position.
- **Library row and catalog.** UpsertExercise refuses an unknown catalog exercise
  (`catalog_exercise_not_found`) on both sides: the read model answers `hasCatalogExercise`
  from the phone's catalog copy. A merged row stays out of library lists (S9 filters
  `merged_into`).
- **Low priority** (`LogUiEvent`, `LogVoiceTurn`) is sent after normal commands and never
  shows the offline indicator.
- **`RedeemPromo`** runs synchronously through an Edge Function, needs network, bypasses the
  outbox.
