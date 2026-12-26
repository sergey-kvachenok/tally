# Decisions — data model

What each entity holds and how it behaves: requirements 2, 3.2, 4, 6, 7 and 8. The rules below are
what the schema adds. The schema grows step by step from these rules; a table, a column or a
function named below that the code does not have is the target of the step that builds it. How the
database is opened, checked and migrated: `local-data.md`.

## Shape and integrity

- **Before every change of the schema** (owner, 23 Dec 2026) say, and show the owner before the
  code: the one owner of each fact (CLAUDE.md, "One source of truth"; what can be derived is not
  stored, an exception needs the owner's approval); what each new key does on a delete, and that
  "Undo" restores it exactly; what the change does to the file, to a restore and to a database
  already on a phone (`backup-file.md`, `local-data.md`).
- **The schema is normalized:** one table per entity with explicit columns, no JSON in place of
  fields.
- **A row of the user** has an `id` (a client uuid) or the natural key its rule below names. It
  has no owner and no clock: a time that is a fact (the start of a workout, the «Готово»
  of a set) is a column with a meaning of its own.
- **Table shapes have one owner**, the Zod row schema of the table (the user's tables:
  `ROW_SCHEMAS`, the catalog's: `CATALOG_TABLES`, `packages/shared/src/model/table-shape`; the
  service tables: `apps/mobile/src/lib/db`). What a schema does not say of a user's table is declared
  beside it, typed by its fields: its key, what is unique, also over the rows where a column holds a value,
  what it refers to and what a delete of that does, what else its rows are found by, and the operations a command may write (`TABLE_FACTS`). A rule between two
  columns of a row is in `ROW_RULES` (a weight needs its unit). The phone's tables are generated from
  these: the column names, storage types, nullability, keys, indexes, checks
  and references. Which fields an exercise of each type has and
  what the texts of the catalog may hold is checked on the catalog's source, not by the database.
- **Enum-like columns are text + check** under the `as const` constants of `packages/shared` (the
  owner), generated from them with the table's shape (`deliberate-twins.md`).
- **A number out of its range or with more decimals than its domain** is refused, never rounded
  (`decimalBetweenSchema`).

## Entities

- **Catalog and the user's changes are stored apart** (requirements 2.3). The catalog is reference
  data that ships with the app (`local-data.md`, "The catalog"); every exercise carries the
  `catalogVersion` of the source it came with. Own exercises are user rows that no catalog update
  touches.
- **The catalog's source owns retirement** (owner, 23 Dec 2026). A released entry never disappears:
  a retired one stays in the source, marked, with its names, so what the user recorded under it
  keeps its name on any phone and after a restore of an old file. The source is
  `packages/shared/src/catalog/catalog.json`.
- **A change of the catalog is held to what was released.** Released is the source on `develop`, since
  every merge there publishes an update to "Tally Dev"; git keeps it, and there is no record of it
  beside. `pnpm catalog:check` compares the source with that one, and CI runs it on every pull request.
  Refused are a lost entry, another type or other cardio fields, changed content without a newer
  version, and an older version, a revert of a released change among them; an order says nothing
  (`packages/shared/src/catalog/release.ts`).
- **A save writes only what its form edits.** A command that saves a form never sends again a column
  the form does not edit: it would write back an old copy of a fact that has another writer. A fact
  with another writer that would stand on a row a form saves whole is a row of its own (the archive,
  below).
- **A published catalog entry keeps its type and its cardio fields**, a retired one too. They say
  what a set records, so under others the sets the user gave the exercise would lose numbers at the
  next save. An exercise that is to record something else is a new entry, and the old one is
  retired.
- **A catalog exercise is referred to directly** (owner, 16 Dec 2026). A card of a workout and a
  program workout name a catalog exercise by its catalog entry and an own exercise by its own row
  (requirements 3.2); a set names its card only. The user's edits of a catalog exercise are one
  separate user row, keyed by the catalog exercise: one per exercise (requirements 2.3). It holds
  only the changed fields of requirements 2.3 and exists only while it holds one
  (`saysAnything`, `packages/shared/src/exercise/catalog-edits.ts`): the first edit writes it, a
  reset and the last edit taken back delete it, and each inverse restores what was there. A reset
  that has to leave the exercise without a group (requirements 4.7) leaves that one edit.
- **Ready programs** are reference data that ships in the app (`local-data.md`, "The catalog");
  taking one copies it into the user's programs (requirements 6.5).
- **One group per exercise**, or none (requirements 2.2): a catalog muscle group or an own
  group. Two columns name it, of which at most one is filled, on an own exercise and on the edits of
  a catalog one; `packages/shared/src/model/group.ts` owns them, the one key a group has
  on the phone (`groupKeyOf`) and the two rules between them: `GROUP_RULES`, at most one, for what is in a
  group (an own exercise, the edits), and `GROUP_ROW_RULES`, exactly one, for a row about a group (its
  place, its archive). A muscle group is a value
  of a list, not a row; an own group is a row (`own_groups`) with a name of the user's. Every list of
  groups takes both kinds from one place, `packages/shared/src/exercise/groups.ts`: which there are,
  their order, which are in the archive, and under which list an exercise stands.
- **The place of a group is a row of its own** (`group_places`), of a muscle group as of an own one;
  a muscle group without a row stands at its place in requirements 2.2. A new own group is given the
  place after every other, those in the archive too, so a group that comes back stands where it
  stood. A new order of the groups outside the archive leaves each archived one its turn among all
  of them, and one function turns it into places (`movedGroups`,
  `packages/shared/src/exercise/groups.ts`): the turns keep the places they have, gaps too, and a
  turn without a place or not after the one before it gets the next. The places and the archive of
  the groups are the user's data, so they are in the file (requirements «4.1а»).
- **An archived group is a row of its own** (`archived_groups`; owner, 24 Dec 2026), and to bring the
  group back deletes it. Nothing is written to its exercises, and which went with it is not stored: they
  are the ones of the group, and the exercises archived one by one have their own rows (below), so the
  group comes back without them (requirements 4.9). The number of exercises of a group and the counter
  of «Архив» are counted from the rows. So an update of the catalog that moves an exercise to another group
  moves it for everyone who did not edit its group, into an archived group or out of one too.
- **Units and types are stored as recorded**: requirements 3.2 «Единицы» and «Тип в истории»
  say what each number and each past workout keep; body weight: requirements 7.1.
- **A workout is a row**, its cards are rows and their sets are rows (`workouts`, `workout_exercises`,
  `workout_sets`; `packages/shared/src/model/workout.ts`; owner, 24 Dec 2026).
  - **What a workout is stands apart from its times** (owner, 26 Dec 2026): it runs, is a draft or is
    finished, and no time is invented to say so. The state alone says that it runs (`RUNNING`,
    `packages/shared/src/model/workout.ts`): the index, the queries and the commands take it from there, and
    an empty end says nothing. The empty start and the draft come with step 12g.

    | State                             | Start | End     |
    | --------------------------------- | ----- | ------- |
    | Runs                              | known | none    |
    | Draft of a past workout           | none  | none    |
    | Finished live                     | known | known   |
    | Finished, the clock was set back  | known | unknown |
    | Recorded later (requirements 7.1) | none  | none    |

    The database refuses an end of a running workout, and one before the start, since it would hide a bug.
    A finish at a time before the start keeps the start, leaves the end and the duration unknown and is
    reported. One runs and one is a draft at most, and the two may be there together.

  - **A workout keeps its local day** (owner, 26 Dec 2026), set when it starts (`localDayOf`,
    `packages/shared/src/workout/local-day.ts`) from the clock and the time zone the app injects: a start in
    UTC does not give the day once the phone is in another time zone. One that starts before midnight and
    ends after it is of the day it started. One recorded later has the day the user chose.
  - **The duration of a workout recorded live is counted** from its start, its end and its pause and
    never stored (owner, 26 Dec 2026). Only one recorded later stores a duration, the minutes the user
    typed, if they did (step 12g); it has no start and no end, so no workout has both. The pause is one
    number of seconds, not a list of pauses (step 8).
  - One workout runs at a time: a partial unique index refuses a second. The time of a running one is not
    stored, it is read from its start.
  - **What it was started from** (owner, 26 Dec 2026; step 10): the permanent id of the program workout,
    and the names of the workout and of its program as they were that day, which outlive both. Until then
    a workout has no title and the screen says «Тренировка».
  - A card names its exercise (above; the same one may stand in a workout twice) and keeps what the
    exercise was when it entered: its type, what cardio records, the units, and the steps of a weight. All
    of it is resolved then (`cardSettingsOf`, `packages/shared/src/workout/entry.ts`), so none of it
    follows a later change of the library or of the app's settings. The name and the note are not kept
    on a card: they are the library's (requirements 5.5).
  - A set has its place, its numbers and, in a workout recorded live, the time of its «Готово»,
    which a later edit never moves; without it the set is not done. That a set is done and when stay this
    one fact until step 12b, which adds the first set done at an unknown time (requirements 7.1): a second
    column before it would repeat the first. The numbers of a set are in the units of its card, so the set
    names none and every value is converted before it enters a card.
  - **The plan of a set is not stored** (owner, 26 Dec 2026). A finished workout keeps the sets that were
    not done of an exercise that was begun, as rows like the done ones, so «не сделано: 3» is counted from
    them; an exercise without a done set is not kept (requirements 5.5). The hint of requirements 5.2
    «Подсказка прогрессии» compares the last time with the program.
  - The places of the cards and of the sets are not unique in the tables: they are the commands' rule
    (`commands.md`, "Cards stay at positions 0..n-1").
- **Programs store differences only.** A program workout names the exercise as "A catalog
  exercise is referred to directly" says and stores only what differs from the library
  (requirements 3.2, 6.3). Each program keeps its own place in its round and the round's done
  and skipped workouts (requirements 5.1, 6.1). A finished workout names the program workout it
  started from by its permanent id, never by name (requirements 3.2 «История»).
- **The rest before a set is a fact of the set**, stored with it as requirements 5.3
  «Что записывается» says, never a statistic (step 6).
- **The exercise note is a library field** (requirements 2.3); there is no workout note or note
  per workout card in the first version (requirements 9).
- **The number of workouts of an exercise is a statistic** (owner, 23 Dec 2026; requirements 3.2):
  it is counted from the history and stored in no row. Whether an own exercise may be deleted
  (requirements 4.7) is the same question, so `countFinishedWorkouts` of the read model answers both,
  for the command and once for the form when it opens (`apps/mobile/src/lib/store/history-reader.ts`).
- **A user merge** (requirements 4.10): every card and program workout that named the duplicate then
  names the chosen exercise, by its catalog entry or its own row (above); a past, running or program
  workout that had both keeps both cards, both naming the chosen exercise. «Отменить» gives back
  exactly the references there were (step 15).
- **An own exercise is one row and its sets are rows of their own** (`exercises`, `exercise_sets`;
  their fields: `packages/shared/src/model/exercise.ts`). An empty value is null, and an empty
  setting follows what applies without it, resolved in one place
  (`packages/shared/src/exercise/exercise-settings.ts`): the units and the rest follow the app's
  settings, the weight step the equipment, and the set timer runs as planned. A rest of 0 is a
  value. The chosen and the own weight step carry the unit they are in and say nothing in the other
  one, so an exercise that follows the app's unit never reads a step of kilograms as pounds. The own
  step and the own equipment stay on the row while another one is chosen; a flag says which is used.
  A set keeps the unit of its weight and of its distance, and whether the user changed it by itself
  (requirements 4.6). The settings and the planned values are shapes of their own
  (`exerciseSettingsShape`, `plannedSetShape`), which the row of the user's edits of a catalog
  exercise reuses.
- **The edits of a catalog exercise are a row of differences** (`exercise_edits`,
  `packages/shared/src/model/exercise-edits.ts`), with sets of their own (`exercise_edit_sets`) that are
  one edit together: all of them are there once the user changed any, none before. An empty field is not
  edited. Where the catalog itself has a value, the user can also take it away, so a flag on the row
  says that the group, the equipment or what cardio records is edited, to a value or to none; the
  settings the catalog says nothing of need no flag. A name the user gave is one text for every
  language; one they did not is the catalog's in the language of the app. So a change of the catalog
  reaches everything the user did not edit.
- **The archive is rows of its own** (owner, 23 Dec 2026; requirements 4.9): `archived_exercises`
  (`packages/shared/src/model/archived-exercise.ts`) has a row for each exercise that is in the archive,
  of the catalog or an own one, and to bring one back deletes its row. The row names the exercise as a
  card does (`packages/shared/src/model/named-exercise.ts`). It is not a column of `exercise_edits`: their
  row is written whole by every save, and an archived exercise need not be edited. The row stores no
  time of its own, since no requirement shows one. An own
  exercise goes there instead of being deleted once it has a finished workout (owner, 26 Dec 2026), and
  is not deleted while it is there: the reference to it is NO ACTION. The library leaves the archive out in one place, `libraryIn`
  (`apps/mobile/src/features/library/lib/library.ts`), of an exercise by itself and of a whole group:
  the tiles, the counts, the types, the groups, the search and «Возможно, это» read it. Why an exercise
  is in the archive is said by `archiveOf` beside it, and the form that is only looked at asks it.
- **The catalog and the edits are joined in one place**, `exerciseAsEdited`
  (`packages/shared/src/exercise/catalog-edits.ts`): the library, the search and the form read an
  exercise from it, and no screen or query joins the two itself. The same file owns what counts as an
  edit (`catalogEditsOf`; requirements 4.7 «Сбросить свои правки»). While the catalog's group of an
  exercise is in the archive, "without a group" is no edit of it (`hasCatalogEdits`), and is one again
  once the group is back. A field that is as the form was
  opened with it stays what it was before, edited or not, without a comparison: the catalog may have
  caught up with an edit since, and a name may be the catalog's name of another language.
- **An own exercise holds only what its type records** (requirements 2.1, 2.3), and a cardio exercise
  only what its chosen fields do: `recordedForm`, `packages/shared/src/exercise/recorded-form.ts`. The
  open form may hold more, so a choice taken back finds the values that were there; the save leaves the
  rest out and the command refuses it. A number of a recorded field is never left out, only refused when
  it is out of its bounds. What cardio records is a flag per field, the same columns on a
  catalog entry and on an own exercise (`packages/shared/src/model/cardio-fields.ts`); no flag set means
  nothing of its own, which an own cardio exercise may not be. Between two columns the tables keep
  `ROW_RULES` only; what a type records is the command's.
- **Bounds** of a weight, a step, a distance, repetitions, a time, the number of sets and a note:
  requirements 2.3, named in `packages/shared/src/model/exercise-constants.ts`; of a number that has
  a unit, per unit, in `measure-bounds.ts` beside it. A value beyond one is refused, never clamped.
  The bound of the number's own unit, and of an added weight, is the command's (`weightBoundsOf`,
  `packages/shared/src/exercise/exercise-type.ts`); the column alone does not know the unit and
  holds the most of any. A conversion rounds to the nearest multiple of the step within the bound
  (of a distance: 0.1), so a number that fits still fits after a change of the unit (requirements
  2.3).

## Deletes

- **The delete of an exercise never cascades into programs, workouts or history.** A reference from
  a program or a card of a workout (running, finished or a draft) to `exercises` is NO ACTION, so
  the database refuses a delete that missed one, past the screen too. A row that is a
  part of another one goes with it (a set with its exercise or its card, a card with its workout),
  and the command still names every one of them (`commands.md`, "Apply seam").
- **Archive, not delete,** for catalog exercises, own exercises with workouts and groups
  (requirements 4.7, 4.9; how it is stored: "The archive is rows of its own"). Catalog rows are retired, never deleted.
- **Everything else is deleted for real**: an own exercise without workouts, a program, a
  program workout, a workout, a set, a body-weight entry (requirements 4.7, 6.1, 6.2, 7.1; which
  of them have an "Undo" or a sheet: requirements 1 and those sections). Where an "Undo"
  follows, the inverse brings the rows back (`commands.md`, "Restore = the same create
  command"); there is no trash and no soft delete.
- **Account deletion** touches no row of the phone (`account.md`).

## Statistics

- **The phone computes every statistic from the recorded sets** (CLAUDE.md, "Who owns what"): the
  graphs, the records, «Лучший раз», the «Рекорд» mark, the durations, the number of workouts. No
  total is stored, so an edit of an old workout changes every number at once. A slow query is made
  faster; no second store of totals is built (step 13).
- **One owner per formula** (the measure of each type, the estimated maximum, the week, the
  average), whichever screen, period or plan asks for it (requirements 7.3, 8.2). The calculation of
  «Лучший раз» is built in step 5b, for the start values, and reused in 13v. The measure of a set is
  `mainMeasureOf` (`packages/shared/src/exercise/main-measure.ts`); which times count, which is the best
  and which the last is `pastTimesOf` (`packages/shared/src/workout/past-times.ts`). The database only finds
  the sets of an exercise (`getPastSets` of the read model): no formula, no type and no order is written in SQL.
- **Numbers are exact until they are shown.** What is converted, compared and rounded, and when:
  requirements 3.2 «Единицы». An empty value is not counted (requirements 7.3).
- **A workout belongs to the day it was done**, not to the day it was recorded (requirements 7.1); it is
  stored ("A workout keeps its local day").
- **The draft of a past workout and the running one are in no statistic** (requirements 7.1).
