# Decisions — commands

Binding rules of the command vocabulary. What each gesture does: the requirements; command
names: `packages/shared/src/commands/vocabulary.ts` (`COMMAND_KIND`); each command's inverse:
its applier.
This file holds only what the requirements leave to the implementation; a step that adds a
command adds its rules here. History lives in git log, never here. The server side named here
(`apply_commands`, `command_log`) is built (`supabase/migrations/0005_write_path.sql`;
`offline.md`, "Server dispatcher").

- **Envelope.** The phone's command is `commandEnvelopeSchema` plus the kind's payload
  (`packages/shared/src/commands/envelope.ts`) and the `changes` its shared applier wrote
  (`offline.md`, "Row changes"). All entity ids are client UUID v4 inside the payload, so a
  command applies identically on the phone and on the server without waiting for a response.
  The cap on the stored envelope's size (`cmd_max_envelope_bytes()`, the bytes of its canonical
  JSON text) applies to the whole envelope, `changes` included, and is the server's alone: the
  phone keeps no copy of it.
- **Idempotency.** `command_log(user_id, command_id)` forever: command ids are the account's
  (owner, 17 Dec 2026), so the same id in another account is another command. Same id, kind and
  payload again → its stored result with `duplicate: true`, nothing written; same id, different
  kind or payload → `command_id_reused`, not logged. `changes` are stored with the envelope but
  never compared or read for a replay.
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
  about to change (a deleted set is gone afterwards) and returns an i18n key + params. Only a kind whose gesture has an «Отменить» is
  described (`DESCRIBERS`); what another one did, its screen says. A gesture whose toast says what no
  command knows gives the text itself (`DispatchOptions.message`): how many exercises went to the archive
  with a group is what the library lists in it (`ArchiveGroup`). `toastMessageOf`
  (`apps/mobile/src/lib/store/toast-message.ts`) decides between the two, and that a gesture without an
  «Отменить» has neither.
- **Voice flag:** `voice.md`.
- **Local commands** go through `dispatch` but never to the outbox and have no SQL side. Their
  state lives in phone-only tables, so it survives a restart; they have no inverse. The
  vocabulary has none now.
- **Cards stay at positions 0..n-1.** A card entering at p moves the cards at or after p down
  by one, a card leaving p moves the cards after it up by one; a reorder names every
  card once. So adding and removing a card are exact inverses. The one exception is what «Убрать» leaves:
  two cards at one place, or a place without a card, until the next command that moves them (`offline.md`,
  "The user decides about a refusal").
- **Restore = the same create command.** A create carries the whole entity (a card with its
  sets as rows), so the inverse of its delete restores it exactly, with its own ids and place.
  A create that is not destructive (a new own exercise) has no inverse. The delete of an own
  exercise has an inverse of its own kind, `RestoreExercise` (below): its create is a form, which checks
  more than the tables do.
- **An own exercise is deleted with its sets by one command.** `DeleteExercise` names every set the
  phone has of it (above, "Apply seam"), and every card it has in the running workout with its sets, done
  ones too (requirements 4.7); the other cards close up. `RestoreExercise` puts each card back at its
  place; it is refused once that workout runs no more. `RestoreExercise` says the rows as they were, each set at its
  place, and is held to the tables' rules only: after «Убрать» an exercise may have a set too many, two
  sets at one place or a set of another type (`offline.md`, "The user decides about a refusal"), which
  `CreateExercise` would refuse or number anew, and an «Отменить» brings back what was there.
- **A workout is written by its gestures** (requirements 5.1, 5.2). `StartWorkout` and
  `CompleteWorkoutSet` carry the time of the tap, taken when the command is made: `clientTs` only orders
  commands. `AddWorkoutExercise` carries the numbers its sets start with in the units they were entered in,
  chosen in one place (`startSets`, `packages/shared/src/workout/entry.ts`); the applier takes the rest of
  the card from the library as the phone has it, and converts the numbers. `EditWorkoutSet` is one
  command per completed gesture and names the numbers that changed. An empty number that is filled fills
  the later sets that are not done where it is empty, and nothing else passes on (`changedSets`,
  `packages/shared/src/workout/card-sets.ts`). A set that is done is neither done again nor changed by
  these commands. Which set is next is said by `nextTurn` (`packages/shared/src/workout/turns.ts`), and
  no command stores it. None of them has an inverse: the requirements give them no «Отменить». Each writes
  whole rows (`offline.md`, "The user decides about a refusal").
- **An exercise with a time enters a workout from step 10b**, with the timer of a set. Until then the list
  does not offer it and the command refuses it, by one predicate (`entersWorkout`,
  `packages/shared/src/workout/entry.ts`), which goes with that step.
- **The form of an own exercise is one command.** `CreateExercise` and `SaveExercise` carry the
  whole form with its sets in their order (`exerciseFormPayloadSchema`); a set's place is its place
  in the list, a set the form has no more is deleted. Both write the exercise and every set as whole
  rows, changed or not, so the rows a save writes are the same whether the server took the changes
  before it or not; a set that only a refused save had deleted is not among them (`offline.md`, "The
  user decides about a refusal"). Neither has an inverse: the requirements give them no «Отменить»
  (4.6, 4.7). What a set of each type records and which type has equipment is the payload's rule
  (`packages/shared/src/exercise/exercise-type.ts`), not the tables'.
- **The form of a catalog exercise is saved as its edits.** The form and its save are those of an
  own exercise; `SaveCatalogExercise` then carries every edit of the exercise and, when they are
  edited, every set, again whole (`catalogEditsOf`: `data-model.md`, "The catalog and the edits are
  joined in one place"). The row there is keeps its id; an exercise without a row and without an
  edit gets none. The applier refuses edits that over the phone's copy of the catalog do not make an
  exercise a form could save (`exerciseFormPayloadSchema`). It has no inverse, as `SaveExercise`.
  `ResetCatalogExercise` clears the edits and deletes their sets; its inverse,
  `RestoreCatalogExercise`, says all of them as the rows were, the sets in the shape `RestoreExercise` has
  (`storedSetsSchema`: a set too many and two at one place too), and is not checked against the catalog, so that
  a change of the catalog never keeps an «Отменить» from bringing back what was there.
- **The archive is no edit.** `ArchiveCatalogExercise` and its inverse `UnarchiveCatalogExercise` write
  and delete one row of their own (`data-model.md`, "The archive is rows of its own"), never the edits,
  and no save, reset or «Отменить» of a reset writes that row. An exercise in the archive is neither
  saved nor reset: the applier refuses (`catalogExerciseOf`). The «Отменить» of a reset made before the
  exercise went there still brings the edits back, and the exercise stays in the archive. One case writes
  an edit: an exercise that comes back while its group is in the archive comes back without a group, in
  the same command, and its inverse, `RearchiveCatalogExercise`, puts back both the row of the archive and
  the edits as they were (a first row of edits stays, empty, as after a reset).
- **A group is archived without a word to its exercises.** `ArchiveGroup` and its inverse
  `UnarchiveGroup` write and delete one row of the group (`data-model.md`, "An archived group is a row of
  its own"), so they cost the same for a group of any size. An exercise in a group of the archive is
  neither saved, reset, archived nor deleted, and nothing is put into such a group: the appliers refuse.
  `CreateGroup` writes the group and its place together and has no inverse, as `RenameGroup` (the
  requirements give them no «Отменить»).
- **A new order of the groups is one command per completed drag.** `OrderGroups` names every group
  outside the archive once, in the new order, and brings the ids for the places that have no row yet; the
  applier refuses a group there is not, one in the archive, one named twice and one left out. It writes
  only the places that change (`data-model.md`, "The place of a group is a row of its own"), so the order
  the groups already have is nothing to send. It has no inverse: the requirements give the order no
  «Отменить» («4.1а»).
- **What the form shows is not what it saves.** A weight stored in the other unit is shown converted and
  rounded, so the form takes the stored sets through `openedSets` and gives them to the command through
  `savedSets` (`packages/shared/src/exercise/exercise-form.ts`): a weight that is still the one it
  opened with keeps its stored number and unit, unless the exercise now has another type. The settings
  go through the form as they are stored; a step of the other unit is only not used
  (`resolveSettings`).
- **One set editor.** What a gesture makes of a list of planned sets, and the conversion of a weight,
  are pure functions of `packages/shared/src/exercise`, over the shape every planned set shares
  (`plannedSetShape`). The list itself is `SetEditor` (`apps/mobile/src/features/exercise`): it takes
  the sets and says what the user did, and knows neither a command nor whose sets they are. The form
  of an exercise uses both. The open set of a workout takes its numbers and their buttons from there; what
  a gesture does to the sets of a card is the workout's (above), since nothing passes on to a set that has
  a number.
- **A form keeps its changes to itself until it is saved.** Nothing of it is a command before «Создать»
  or «Сохранить», so leaving it needs no undo, and it is not among the actions that ask first
  (requirements 1 «Общее»). A save takes the field that is still being typed in first, and a value
  refused there stops the save. What changes behind it, by a sync or a fetch of the catalog, does not
  reach an open form. The «Отменить» of a reset does: a form of that exercise, opened since the reset,
  opens again with the edits that are back, and what was typed in it is given up, or its save would write
  them away (`apps/mobile/src/features/exercise/components/stored-exercise.tsx`).
- **Replace and remove keep done sets.** A card with done sets is never deleted by replace or
  remove: its done sets go to history as that exercise's (requirements 5.5). The gesture is one
  command or one gesture group with one "Undo".
- **Order ties break by id.** Cards on one position are ordered by id in binary order on the
  phone and in Postgres alike.
- **One user's batches never interleave.** `apply_commands` and `register_device` take one
  transaction advisory lock per account (`cmd_lock_account`, a 64-bit hash of the account) before
  anything else, so counts and shifts of two batches (a resend racing a send) cannot cross, and a
  copy of a command id waits for its original and then finds it in the log. A hash collision of
  two accounts only makes one call wait for the other.
- **Storable text.** Text a payload carries is storable (`isStorableText`: no NUL, no lone
  surrogate, which Postgres refuses for the whole call); a text the user types is a `filledTextSchema`,
  which bounds its length in characters as well and refuses a blank one: an empty field is null.
  Validation refuses, it never cleans or trims.
- **Catalog references.** How a card of a workout and a program workout name a catalog exercise:
  `data-model.md`, "A catalog exercise is referred to directly". A command naming an unknown
  catalog entry is refused on both sides: on the phone against its catalog copy
  (`getCatalogEntry`), on the server against the catalog, by the key of the row.
