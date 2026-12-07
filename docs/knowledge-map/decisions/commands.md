# Decisions — commands

Binding rules of the command vocabulary. Design authority: plan §5; command names, inverses
and voice flags: `packages/shared/src/commands/vocabulary.ts` (`COMMAND_SPECS`). History lives
in git log, never here.

- **One vocabulary, three callers.** UI, lock-screen notification and voice dispatch the same
  command kinds; no separate "tool" layer exists.
- **Envelope.** The phone's command is `commandEnvelopeSchema` plus the kind's payload
  (`packages/shared/src/commands/envelope.ts`); the server's RPC also accepts the row-change
  form with `changes` (0051, `.claude/rules/supabase.md`). All entity ids are client UUID v4 inside the payload, so a command applies identically on the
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
  same list with `mergeRowChange` (LWW rule: `decisions/data-model.md`). Children are deleted
  explicitly, never by relying on cascades.
- **Typed union from one registry.** `COMMAND_PAYLOADS` → `knownCommandSchema`; a kind joins
  by a payload file, an applier file and one row each in `COMMAND_PAYLOADS`, `APPLIERS`,
  `DESCRIBERS` (mapped types refuse a missing row). A vocabulary kind without them parses only
  as `commandEnvelopeSchema` and is refused `kind_not_implemented` by apply and describe.
- **Describe before apply.** `describeCommand(command, model)` reads the model the command is
  about to change (a deleted set is gone afterwards) and returns an i18n key + params.
- **Voice flag:** `decisions/voice.md`.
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
- **Replace puts a new card in place.** ReplaceExercise carries the old card's id and the new
  card (its own id, exercise, fields, sets, note); the new card takes the old position and
  `replacedFromExerciseId` (the exercise the place first had; null when it returns to it).
  Running workout: the old card goes with its sets and note, and a card with done sets is
  refused (`workout_exercise_has_done_sets`; the screen adds a card after it and marks its
  pending sets not done under one toast). Finished workout (fixing history): the old card's
  sets and note move to the new card, which brings none; no exercise is ever renamed. The
  inverse puts the old card back the same way.
- **A set done on one phone survives the other's deletes.** LogSet and EditSet carry `restore`
  (workout, exercise, position, the set as the phone had it; built by `lostSetOf`). Chosen over
  a server snapshot store: the phone has the data, both sides apply it the same pure way, and
  no new table or pull scope is needed. Delivered after the delete: the card comes back with
  its own id and exercise at its old place (clamped, the cards after it move down; after a
  replace the new card stays below), or the set returns into its card (after the last set if
  its number was taken); both may restore into a finished workout (rules below).
  Delivered before the delete: a delete never removes a row a later command wrote (clientTs)
  and is refused (`written_later`: RemoveExercise, DeleteSet, running ReplaceExercise,
  DiscardWorkout); the deleting phone keeps it quarantined until its user decides
  (offline.md).
- **A done set is never lost to a finished workout.** LogSet into a finished workout is
  accepted whatever the finish kind (auto, manual) and whichever device holds the workout, for
  a set that is there and one brought back from `restore`; `finishedAt` = max(finishedAt,
  doneAt), the finish kind stays. LogSet is a live gesture ("✓", notification, voice): the
  history screen fixes values with EditSet and adds rows with AddSet (no open check), so only a
  late offline "✓" reaches a finished workout. UnlogSet that empties such a workout leaves it
  in history; the user deletes it there. A LogSet also writes into a workout in the trash (it
  stays there; restored, it has the set); DeleteWorkout arrives with the trash (S3), until
  then only the LogSet side exists. EditSet into the trash stays refused.
- **A finish never ends before a done set.** FinishWorkout sets `finishedAt` = max(its
  finishedAt, the last doneAt), so a finish and a set logged elsewhere commute. `finishedAt`
  never moves back by itself (UnlogSet leaves it). Remaining race: UnlogSet of the last set ∥
  FinishWorkout ends at that set's doneAt when the finish applies first, at the finish's own
  time when the unlog does; both are history, nothing is lost.
- **A set done in a discarded workout brings the workout back finished.** `restore.workout`
  carries the row's start fields (startedAt, template, version, program item, rest, unit).
  A LogSet that finds its workout gone ("Start new" on another phone) recreates it with
  `finishedAt` = its doneAt and `finishKind` auto, held by the logging device, then its card
  and set: the other phone's new workout stays the only active one, the old one is history.
  EditSet never recreates a workout (no done work in it: `workout_not_found`). A doneAt before
  startedAt is `finish_before_start`.
- **"Start new" is one command.** StartWorkout with `replaces` (the running workout it ends),
  no DiscardWorkout before it, so no false refusal is shown. If that workout still runs where
  the start applies, the start closes it: with a done set it is finished automatically
  (`finishedAt` = its last doneAt, never before startedAt; `finishKind` auto), without one it is
  deleted with its cards, sets, notes and draft (a set logged there later brings it back, rule
  above). Without `replaces`, or when another workout runs, StartWorkout is refused
  `active_workout_exists` (voice "start" while running). So no set of either phone is lost and
  exactly one workout is active: the new one.
- **"Undo" of "Start new" brings the old workout back.** The inverse is DiscardWorkout of the
  new workout with `replaced`, sized for one envelope. The start finished the old workout (it
  had a done set; the server has it): `{kind: reopen, workoutId}`, the undo reopens it and
  writes nothing else, so rows deleted in its history stay deleted. The reopen obeys last
  write wins on the workout's lifecycle (`lifecycleTs`, below): it yields to a later finish
  (the undo still discards the new workout, the old one stays finished), so finish, "Start
  new" and its undo end alike in every delivery order and the later intent wins. Not refused
  (`written_later`): a refusal would keep the new workout in one order only. The start deleted it (no done set): `{kind: restore, ...}`, a
  compact snapshot (start fields; cards' own fields in order; pending sets as id, number, type,
  unit and plan; notes as they are; the phone's draft, which the server ignores). The workout
  is made again, or reopened when another phone's set brought it back; what it lacks returns
  (missing cards after its cards in their old order, a taken set number moves the set last, a
  snapshot note only where the card or workout has none), what was written meanwhile stays.
  Reopening hands the workout to the undoing device. Whatever the kind, reopening yields to a
  newer `lifecycleTs` (another phone brought the workout back with a set and finished it); a
  restore then still brings back what the workout lacks, so it holds the same cards, sets and
  notes in every delivery order, finished. Refused before anything is written:
  another running workout (`active_workout_exists`, never two), the workout gone (reopen) or
  in the trash, a template, version or round item not the caller's (SQL; the shared model has
  no templates yet), a card now in another workout, an exercise gone. Forged snapshots never
  parse: `replaced` is not the discarded workout, ids repeat nowhere, one workout note. Chosen
  over a new kind: DiscardWorkout is already the inverse of StartWorkout, and the restore
  follows RemoveExercise ↔ AddExercise (the inverse carries the content). An undo has no
  expiry; against another phone's finish the later clientTs wins (above). Known race: when a
  restore comes after another phone's set brought the workout back, the order of the cards
  depends on the delivery order (positions stay 0..n-1, no set is lost).
- **Last write wins on the workout's lifecycle.** A workout has its own lifecycle clock,
  `lifecycleTs` (`lifecycle_ts`, backfilled from `client_ts`), apart from the row's `clientTs`.
  Only the start, a finish (manual or auto), a reopen, the close by "Start new" and the reopen
  by its undo move it (never back: `mergeRowChange` keeps the later); edits, claims and logged
  sets move `clientTs` only. A workout a LogSet makes again takes its `startedAt`. FinishWorkout
  older than `lifecycleTs` is refused `written_later`; one newer than an automatic close
  finishes the workout again (no undo: it was finished before); the undo's reopen yields to a
  newer `lifecycleTs`. So finish vs an edit (unit, start) commutes, finish vs claim ends
  finished, an edit of `finishedAt` vs a reopen ends running, and finish, edit or claim vs
  "Start new" and its undo end alike in every order. Known: a claim vs "Start new" and its
  undo may leave a different `activeDeviceId` by order (who holds the workout, not whether it
  runs).
- **One envelope, never refused for its size.** Both sides weigh an envelope alike: the
  UTF-8 bytes of its jsonb text (`octet_length(c::text)`; the phone prints JSON the same way,
  `jsonbText`). The server stores an envelope up to `MAX_ENVELOPE_BYTES`
  (`cmd_max_envelope_bytes`); the phone lets a command or an "Undo" weigh at most
  `ENVELOPE_BUDGET_BYTES` (the cap less `ENVELOPE_MARGIN_BYTES` for an undo's own source and
  priority) and
  checks it in dispatch before the local apply: a larger command is refused (`too_large`) and
  reported; an "Undo" that does not fit is not offered (the toast shows the message without
  it) and reported. So whatever the phone accepts the server accepts by size. Text a payload
  carries is storable (`textSchema`: no NUL, no lone surrogate, which Postgres refuses for the
  whole call); validation refuses it, never cleans it.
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
  `merged_into`); nothing is refused, so nothing needs repair. A merged row's fields (step,
  unit, …) reach the live row when its command is the later write (LWW by clientTs). Merges
  follow one hop, and only to the user's live row (`cmd_live_exercise` / `liveExerciseId`);
  who may write `merged_into` is open: the trigger of 0032 refuses only direct client writes,
  which no client has since 0053, and the row-change path writes the `mergedInto` a client
  sends (0051). These
  merges are not user merges: they never enter `exercise_merges`, so UnmergeExercises (S9)
  cannot split them.
- **Order ties break by id.** Cards on one position are ordered by id in binary order in the
  memory model, SQLite and Postgres alike.
- **One user's batches never interleave.** `apply_commands` takes a transaction advisory lock
  per user before applying, so counts, shifts and live-row lookups of two batches (two phones,
  a resend racing a send) cannot cross.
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
