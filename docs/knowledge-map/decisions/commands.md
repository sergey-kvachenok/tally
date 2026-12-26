# Decisions — commands

Binding rules of the command vocabulary. What each gesture does: the requirements; command names:
`packages/shared/src/commands/vocabulary.ts` (`COMMAND_KIND`); each command's inverse: its applier.
This file holds only what the requirements leave to the implementation; a step that adds a command
adds its rules here.

- **A command is a kind and a payload.** It is applied on the phone at once, in one transaction with
  the rows it changes, and is neither stored nor sent: what lasts is the rows. All ids of new
  entities are UUID v4 inside the payload, and a time that is a fact is a field of the payload,
  taken when the command is made: applying a command makes neither.
- **Inverse = undo** (CLAUDE.md, "Invariants"). The applier returns the inverse with its changes; it
  restores every domain field (a restore carries the full rows; same-kind inverses carry the
  previous values of exactly the patched fields).
- **Inverse carries kind + payload only,** like every command; the undoing gesture dispatches it.
- **Apply seam.** An applier is pure: `(ReadModel, Command) → ApplyResult`, reading only
  through `ReadModel` and writing only `RowChange[]` (camelCase rows, `TABLE_NAME`). The phone's
  SQLite writer and `createMemoryModel` consume the same list with `mergeRowChange`: an upsert names
  every field of the row, an update the ones it changes. Children are deleted explicitly, never by
  relying on cascades, so the inverse knows every row it brings back.
- **Describe before apply.** `describeCommand(command, model)` reads the model the command is
  about to change (a deleted set is gone afterwards) and returns an i18n key + params. Only a kind whose gesture has an «Отменить» is
  described (`DESCRIBERS`); what another one did, its screen says. A gesture whose toast says what no
  command knows gives the text itself (`DispatchOptions.message`): how many exercises went to the archive
  with a group is what the library lists in it (`ArchiveGroup`). `toastMessageOf`
  (`apps/mobile/src/lib/store/toast-message.ts`) decides between the two, and that a gesture without an
  «Отменить» has neither.
- **Voice flag:** `voice.md`.
- **Cards stay at positions 0..n-1.** A card entering at p moves the cards at or after p down
  by one, a card leaving p moves the cards after it up by one; a reorder names every
  card once. So adding and removing a card are exact inverses. The sets of a card keep their places
  the same way (`packages/shared/src/commands/apply/place-changes.ts`).
- **Restore = the same create command.** A create carries the whole entity (a card with its
  sets as rows), so the inverse of its delete restores it exactly, with its own ids and place.
  A create that is not destructive (a new own exercise) has no inverse. The delete of an own
  exercise has an inverse of its own kind, `RestoreExercise` (below): its create is a form, which checks
  more than the tables do. So has the delete of a set of a workout, `RestoreWorkoutSet`: the create of
  one takes its numbers from the last set.
- **An own exercise is deleted with its sets by one command.** `DeleteExercise` names every set the
  phone has of it (above, "Apply seam"), and every card it has in the running workout with its sets,
  done ones too (requirements 4.7); the other cards close up. Which cards those are the sheet and the
  applier ask one predicate (`isCardOfOwn`, `packages/shared/src/workout/entry.ts`), so the sheet names
  what goes. One that stands in a finished workout is not deleted (requirements 4.7): the applier asks
  `countFinishedWorkouts` of the read model, and past it the database refuses. `RestoreExercise` puts each
  card back at its place; it is refused once that workout runs no more. It says the rows as they were,
  each set at its place, and is held to the tables' rules only, so an «Отменить» brings back what was
  there whatever a form would say of it. When programs (step 9) and the draft of a past workout (step
  12g) name exercises, the delete and its restore carry those places too (requirements 4.7).
- **A workout is written by its gestures** (requirements 5.1, 5.2). `StartWorkout` and
  `CompleteWorkoutSet` carry the time of the tap. `AddWorkoutExercise` carries the numbers its sets
  start with in the units they were entered in, chosen in one place (`startSets`,
  `packages/shared/src/workout/entry.ts`); the applier takes the rest of the card from the library,
  and converts and rounds the numbers once. The gesture chooses, not the applier: it names the id of every
  set, so it has to know how many there are, and later the user chooses the source (requirements 3.2
  «Откуда брать значения», «Повторить тренировку»), which no command could work out again. The applier
  trusts no number for that: one out of the bounds of the exercise is refused. `EditWorkoutSet` is one command per completed gesture and names the
  numbers that changed, of that set only. `CompleteWorkoutSet` writes the set and the later ones that
  its numbers fill in one command (`setsOnDone`, `packages/shared/src/workout/card-sets.ts`): what
  passes on is the plan the set holds, never what a timer measured (step 6b). Whether a set can be
  done the screen and the applier ask one predicate (`canBeDone`, the same file). A set that is done
  is not done again; `EditWorkoutSet` corrects its numbers, and it stays done since the same time. None
  of them is ever left empty (`editedNumbers`, the same file). Which set is next is said by `nextTurn`
  (`packages/shared/src/workout/turns.ts`), and no command stores it. `AddWorkoutSet` names the card and
  the id of the set, and the applier takes the numbers from the last set of the card (`setToRepeat`,
  `packages/shared/src/exercise/set-editor.ts`, as the form does). `DeleteWorkoutSet` takes a set out, done
  or not, but never the only one; its inverse carries the whole row, and is refused once the card is gone,
  is full or its workout runs no more. No other of these gestures has an inverse: the requirements give
  them no «Отменить».
- **A workout ends in one of two ways,** and one predicate says which (`hasDoneSet`,
  `packages/shared/src/workout/card-sets.ts`), for the button and for the appliers. With a done set it is
  finished: `FinishWorkout` carries the time of the tap, takes the exercises without a done set away with
  their sets and leaves the undone sets of the others (requirements 5.5). It has no inverse. Without one it
  is cancelled: `CancelWorkout` deletes it with its cards and their sets, and its inverse, `RestoreWorkout`,
  brings the rows back as they were. That one is refused while another workout runs, and once an own
  exercise of its cards was deleted. An end before the start is not written (`data-model.md`, "What a workout
  is stands apart from its times"): the applier says so with its changes (`APPLY_PROBLEM`), and the dispatch
  reports it.
- **The weight step of a workout is of its card.** `ChangeWorkoutWeightStep` carries one choice of the row
  «Шаг веса» (`StepChange`, `packages/shared/src/exercise/step-change.ts`), which the form of an exercise
  applies to its settings (`withStepChange`) and a workout to the card; the library never follows. A card
  keeps the offered step under an own one, so an own step that is emptied returns to it.
- **An exercise with a time enters a workout from step 6b**, with the timer of a set. Until then the
  list does not offer it and the command refuses it, by one predicate (`entersWorkout`,
  `packages/shared/src/workout/entry.ts`), which goes with that step, and with it all that only carries
  its answer: `libraryWhere` (`apps/mobile/src/features/library/lib/library.ts`), `takes` of `ExercisePlace` (below) and of `Lookalike`
  (`apps/mobile/src/features/library/components/lookalike.tsx`),
  `apps/mobile/src/features/exercise/lib/offered-choices.ts` and the parameter `cardioFields` of
  `switchType` (`packages/shared/src/exercise/exercise-form.ts`). By them the form of a new exercise
  opened from the workout has no type and no field with a time, and «Возможно, это» names no such
  exercise.
- **An exercise created from a workout is created and added by one group** (`useEnterWorkout`,
  `apps/mobile/src/features/workout/hooks/use-enter-workout.ts`): `CreateExercise`, then the same
  `AddWorkoutExercise` as of one that was in the library, made from the sets just written. The requirements
  give it no «Отменить» (5.5), and when one of the two fails neither is left. The form knows no workout:
  what differs by where it was opened from is one value (`ExercisePlace`,
  `apps/mobile/src/features/exercise/lib/exercise-draft.ts`).
- **A gesture that names a workout which ended or went says so** (`failureMessageOf`,
  `apps/mobile/src/lib/store/toast-message.ts`), and so does one on a card or a set whose workout is
  there but ended. One on a card or a set that is itself gone is refused before its workout is looked at,
  and gets the general message. Either changes nothing, and a form opened from the workout stays with
  what was typed.
- **The form of an own exercise is one command.** `CreateExercise` and `SaveExercise` carry the
  whole form with its sets in their order (`exerciseFormPayloadSchema`); a set's place is its place
  in the list, a set the form has no more is deleted. Neither has an inverse: the requirements give
  them no «Отменить» (4.6, 4.7). What a set of each type records and which type has equipment is the
  payload's rule (`packages/shared/src/exercise/exercise-type.ts`), not the tables'.
- **The form of a catalog exercise is saved as its edits.** The form and its save are those of an
  own exercise; `SaveCatalogExercise` then carries every edit of the exercise and, when they are
  edited, every set, again whole (`catalogEditsOf`: `data-model.md`, "The catalog and the edits are
  joined in one place"). An exercise without an edit has no row (`data-model.md`, "A catalog
  exercise is referred to directly"); a row that stays keeps its id. The applier refuses edits that
  over the catalog do not make an exercise a form could save (`exerciseFormPayloadSchema`). It has
  no inverse, as `SaveExercise`. `ResetCatalogExercise` takes the edits back with their sets (what
  then becomes of the row: the same section); its inverse, `RestoreCatalogExercise`, brings all of
  them back as the rows were, the sets in the shape `RestoreExercise` has (`storedSetsSchema`: a set
  too many and two at one place too), and is not checked against the catalog, so that a change of
  the catalog never keeps an «Отменить» from bringing back what was there. It is refused once the exercise
  is edited anew, but for a new choice of no group, which a reset may have left by itself.
- **The archive is no edit.** `ArchiveExercise` and its inverse `UnarchiveExercise`, of an exercise of
  the catalog and of an own one, write and delete one row of their own (`data-model.md`, "The archive is
  rows of its own"), never the exercise or its edits, and no save, reset or «Отменить» of a reset writes
  that row. An exercise in the archive is neither saved, reset nor deleted, nor does it enter a workout:
  the applier refuses (`openExerciseOf`, `packages/shared/src/commands/apply/library-exercise-of.ts`).
  One that stands in the running workout stays there. The «Отменить» of a reset made before the exercise
  went there still brings the edits back, and the exercise stays in the archive. One case writes more:
  an exercise that comes back while its group is in the archive comes back without a group, in the same
  command, which is an edit of one of the catalog and is written to the row of an own one. Its inverse,
  `RearchiveExercise`, puts back both the row of the archive and that row, or the edits, as they were,
  none when there were none; it is refused once they are no longer what the return left, so that nothing
  edited since is lost. A first row of edits has an id of its own (`editsId`), never the id of the row
  of the archive: in a restored file that id may be taken by the edits of another exercise.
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
  the groups already have writes nothing. It has no inverse: the requirements give the order no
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
  of an exercise uses both. A workout takes from there the open set with its numbers and buttons, the row
  «Шаг веса» and, when its sets are spread out, the list of rows (`SetList`) and «+ Подход»
  (`AddSetButton`); what a gesture does to the sets of a card is the workout's (above), since there an
  edit changes its own set only.
- **A form keeps its changes to itself until it is saved.** Nothing of it is a command before
  «Создать» or «Сохранить», so leaving it needs no undo, and it is not among the actions that ask
  first (requirements 1 «Общее»). A save takes the field that is still being typed in first, and a
  value refused there stops the save. What changes behind it does not reach an open form, except the
  «Отменить» of a reset: a form of that exercise, opened since the reset, opens again with the edits
  that are back, and what was typed in it is given up, or its save would write them away
  (`apps/mobile/src/features/exercise/components/stored-exercise.tsx`).
- **Replace and remove keep done sets.** A card with done sets is never deleted by replace or
  remove: its done sets go to history as that exercise's (requirements 5.5). The gesture is one
  command or one gesture group with one "Undo".
- **Order ties break by id.** Cards on one position are ordered by id in binary order, in SQL and in
  TypeScript alike.
- **Storable text.** Text a payload carries is storable (`isStorableText`: no NUL, no lone
  surrogate, which would not come back from the file as they were, `backup-file.md`); a text the
  user types is a `filledTextSchema`, which bounds its length in characters as well and refuses a
  blank one: an empty field is null. Validation refuses, it never cleans or trims.
- **Catalog references.** How a card of a workout and a program workout name a catalog exercise:
  `data-model.md`, "A catalog exercise is referred to directly". A command naming an unknown catalog
  entry is refused (`getCatalogEntry`).
- **«Мои данные» and the account are not commands:** `backup-file.md`, "Restore, add mine, go back,
  erase"; `account.md`.
