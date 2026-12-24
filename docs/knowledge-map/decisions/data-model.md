# Decisions — data model

What each entity holds and how it behaves: requirements 2, 3.2, 4, 6, 7 and 8. The rules below
are what the schema adds. The schema is rebuilt step by step from these rules; nothing of the
old schema is kept for compatibility (migrations: `.claude/rules/supabase.md`). Built so far
(`supabase/migrations`): the settings table with its owner read, the default privileges, the
server-clock trigger, the registration tables and `register_device` with the first settings row
(what is built of the open phone: `account.md`), the row-change allowlist with the client
metadata generated from it (`.claude/rules/supabase.md`, "The client's row-change
metadata is generated from SQL") and the write path: `command_log`, `apply_commands` and
`apply_row_changes` (`offline.md`, "Server dispatcher"), the exercise catalog with
`add_reference_policies` (`0006_catalog.sql`), the groups
of the library (`0007_groups.sql`), the own exercises with their sets (`0008_exercises.sql`), the
user's edits of catalog exercises with theirs (`0009_exercise_edits.sql`), the exercises in the
archive (`0010_archive.sql`) and the workouts with their cards and sets (`0011_workouts.sql`). Every other table, column, function
and policy helper named below is the target of the step that builds it.

## Access and integrity

- **Every user-owned state table** has `id` (client uuid), `user_id`, `created_at`, `updated_at`,
  `client_ts` (a table keyed by `user_id` alone has no `id`). The registration tables (`devices`,
  `account_phones`) are account metadata, not state: no pull and no last-write-wins reads them, so
  they carry no clock. `updated_at` is the server clock (trigger) and only drives pulls; `client_ts`
  is the `clientTs` of the last write (`offline.md`, "Send order") and decides last-write-wins: a
  change older than the row's `client_ts` writes only its own fields and never moves a clock back.
  The rule runs in `mergeRowChange` and in the SQL merge of `apply_row_changes`
  (`deliberate-twins.md`).
- **Client reads are RLS policies** (the live set: `pg_policy` after the migrations replay).
  Owner tables use `add_owner_policies`: the owner reads own rows. Reference tables (the
  exercise catalog, the ready programs) use `add_reference_policies`: every signed-in user
  reads.
- **One write path.** Clients write no table, view or sequence directly: by default privileges
  `anon` and `authenticated` get nothing on a table, sequence or function the migration role
  creates, and a migration grants only the read a client needs. State changes only through
  `apply_commands`. The phone registers itself through `register_device` (security definer;
  `account.md`), which writes only the caller's registration rows; clients have no privilege on
  those tables. The registration creates the first settings row of a new account and never touches
  an existing one (owner, 17 Dec 2026): only for the open phone of an account with no settings row,
  the phone's own first row as it was created there (never the current one: edits reach the server
  through their commands), checked as a row change is and by the table's own checks, and read only
  then (otherwise neither SQL NULL nor a JSON null in its place matters); a refused or missing row
  fails the registration (`register_device`, `supabase/migrations/0005_write_path.sql`). Server-side
  writers: the sign-up trigger, the account functions (`account.md`) and the loader of the exercise
  catalog (`supabase/seed/catalog-load.ts`). The schema test harness must grant like Supabase's
  defaults, so that a missing revoke fails a test; the hosted project is checked after deployment
  (`docs/setup.md`).
- **References stay inside one account.** Every key between two user-owned tables is
  composite, `(ref, user_id)` → `parent (id, user_id)`, keeping its ON DELETE rule (SET NULL
  clears only the reference); a schema test must find a plain one.
  Plain keys remain only to shared reference data and to the owner.
- **Function grants are explicit.** New functions are executable by no client by default
  (default privileges revoked for PUBLIC, `anon`, `authenticated`); a migration grants the
  ones clients call (`register_device`, `apply_commands`, `sync_pull_bound`, the account
  functions) and every
  helper an RLS policy or a client view calls. Column defaults and extension functions that
  client writes evaluate need explicit grants too. Schema helpers (`add_*_policies`,
  `add_server_clocks`, trigger functions) are revoked from clients. Schema tests must
  assert which functions clients can call and that every function a policy or a public view
  calls is executable by `authenticated`; column defaults (`pg_attrdef`)
  and functions a later `create extension` adds are outside that test: grant them explicitly in
  the same migration.
- **Table shapes have one owner**, the Zod row schema of the table (the command-written tables:
  `ROW_SCHEMAS`, the catalog's: `CATALOG_TABLES`, `packages/shared/src/model/table-shape`; the
  phone-only tables: `apps/mobile/src/lib/db`). Two outputs are generated from it. The phone's
  SQLite tables get the column names, storage types, nullability, the key (`TABLE_KEY`) and an index
  for each unique constraint of the server's table (`TABLE_UNIQUE`) and each of its unique indexes over
  the rows where a column is null (`TABLE_UNIQUE_WHILE_NULL`), and no checks: the phone writes
  only what the shared appliers built. The Postgres column set of a synced table
  (owner, 17 Dec 2026) gets the column names, types, nullability and the row-local checks (a
  timestamp's check enforces the precision of the stored instant, not the text form:
  `.claude/rules/supabase.md`, "Time"), the rules between two of its columns (`ROW_RULES`: a weight
  needs its unit), plus the creation time (`rowCreatedShape`); its key, references, defaults,
  triggers and access are the migration's own SQL, and the client's key of the table is generated
  from that key (`.claude/rules/supabase.md`, "The client's row-change metadata is generated from
  SQL"). The catalog's tables, the same on both sides, have their row schemas and their keys in
  `CATALOG_TABLES` and the tables that belong to an exercise in `CATALOG_CHILDREN`
  (`packages/shared/src/model/table-shape`), from which the server's reference, the loader, the
  phone's writes and its request are made; which fields an exercise of each type has and what its
  texts may hold is checked on the source, before the one writer loads it, and not again by SQL. How
  the Postgres shape reaches the migrations and what proves it: `.claude/rules/supabase.md`.
- **Enum-like columns are text + check**, a safety net under the `as const` constants of
  `packages/shared` (the owner), generated from them with the table's shape; a deliberate twin
  (`deliberate-twins.md`).
- **Write functions bypass RLS**: the two entry points clients call, `apply_commands` and
  `register_device`, are security definer, and the helpers they call run with their rights and
  are executable by no client (`supabase/checks/security-definer-functions.sql`); every read and
  write filters by the caller's id; a reference to another account's row is
  refused by the composite keys. Numeric values with more decimals than the column stores, or
  beyond its range, are refused, never rounded: the column is a plain `numeric` whose generated check
  holds the range and the scale of its Zod domain (`decimalBetweenSchema`), since a `numeric(p, s)`
  would round before any check.

## Entities

- **Catalog and the user's changes are stored apart** (requirements 2.3). The catalog is reference
  data, versioned: a load stamps an exercise whose own fields, names or synonyms changed with the
  JSON `catalogVersion`; a phone pulls the exercises with `catalog_version > local`, each with its
  names and synonyms. A copy ships inside the app (`offline.md`, "The catalog on the phone"). Own
  exercises are user rows that no catalog update touches.
- **The catalog's source owns retirement** (owner, 23 Dec 2026). A retired entry stays in
  `supabase/seed/catalog.json`, marked, with its names: a database built anew, the server and the
  copy in the app all know it from there, so what the user recorded under it keeps its name on any
  phone. The loader refuses a source without an entry that was loaded before.
- **A save writes only what its form edits.** A command that saves a form never sends again a column
  the form does not edit: it would write back an old copy of a fact that has another writer. A fact
  with another writer that would stand on a row a form saves whole is a row of its own (the archive,
  below).
- **A published catalog entry keeps its type and its cardio fields**, a retired one too. They say
  what a set records, so under others the sets the user gave the exercise would lose numbers at the
  next save. An exercise that is to record something else is a new entry, and the old one is
  retired. The loader refuses another type or other cardio fields for an entry the database holds.
  Before the first install (`platform.md`) the dev database can be emptied and loaded anew instead.
- **A catalog exercise is referred to directly** (owner, 16 Dec 2026). A card of a workout and
  a program workout name a catalog exercise by its catalog entry and an own exercise by its own row
  (requirements 3.2); a set names its card only. The user's edits of a catalog exercise are one separate user row, which
  appears at the first edit of that exercise. The
  row is keyed by the account and the catalog exercise: one per pair (requirements 2.3). It
  holds only the changed fields of requirements 2.3; «Сбросить свои правки» (requirements 4.7)
  clears them and leaves the row. When the same catalog exercise has such a row on
  the phone and in the account at a sign-in with the phone's own data (requirements 8,
  «Вход на телефоне со своими данными»), the two become the account's one row, and the account
  has precedence (owner, 17 Dec 2026): an exercise setting the account has changed keeps the
  account's value, one it has not changed takes the phone's value, and nothing is compared by
  time. The history of both sides is joined, and the number of workouts follows from it; a workout
  keeps its id, so a repeated sign-in doubles nothing.
  Example: the account has rest 2:00 and 5 workouts of the exercise, the phone renamed it «Жим»
  and did 2 workouts; after the sign-in the row holds «Жим» and rest 2:00, and 7 workouts are
  counted.
- **Ready programs** are reference data versioned like the exercise catalog (the copy in the
  app: `offline.md`); taking one copies it into the user's programs (requirements 6.5).
- **One group per exercise**, or none (requirements 2.2): a catalog muscle group or an own
  group. Two columns name it, of which at most one is filled, on an own exercise and on the edits of
  a catalog one; `packages/shared/src/model/group.ts` owns them, the one key a group has
  on the phone (`groupKeyOf`) and the two rules between them: `GROUP_RULES`, at most one, for what is in a
  group (an own exercise, the edits), and `GROUP_ROW_RULES`, exactly one, for a row about a group (its
  place, its archive). A muscle group is a value
  of a list, not a row; an own group is a row (`own_groups`) with a name of the user's. Every list of
  groups takes both kinds from one place, `packages/shared/src/exercise/groups.ts`: which there are,
  their order, which are in the archive, and under which list an exercise stands.
- **The place of a group is a row of its own** (`group_places`), of a muscle group as of an own one; a
  muscle group without a row stands at its place in requirements 2.2. A new own group is given the place
  after every other, those in the archive too, so a group that comes back stands where it stood. A new
  order of the groups outside the archive leaves each archived one its turn among all of them, and one
  function turns it into places (`movedGroups`, `packages/shared/src/exercise/groups.ts`): the turns keep
  the places they have, gaps too, and a turn without a place or not after the one before it gets the next. The
  order of the groups and which groups are archived belong to the account on the server (requirements
  «4.1а»).
- **An archived group is a row of its own** (`archived_groups`; owner, 24 Dec 2026), and to bring the
  group back deletes it. Nothing is written to its exercises, and which went with it is not stored: they
  are the ones of the group, and the exercises archived one by one have their own rows (below), so the
  group comes back without them (requirements 4.9). The number of exercises of a group and the counter
  of «Архив» are counted from the rows. So an update of the catalog that moves an exercise to another group
  moves it for everyone who did not edit its group, into an archived group or out of one too.
- **Units and types are stored as recorded**: requirements 3.2 «Единицы» and «Тип в истории»
  say what each number and each past workout keep; body weight: requirements 7.1.
- **A workout is a row, its cards are rows and their sets are rows** (`workouts`, `workout_exercises`,
  `workout_sets`; `packages/shared/src/model/workout.ts`; owner, 24 Dec 2026).
  - A workout has its start and its end; without an end it runs. An account has one running workout: the
    partial unique index `workouts_active_idx`, which the phone's own table has too. Its title and its
    duration are not stored: they are read from its cards and its two times.
  - A card names its exercise (above; the same one may stand in a workout twice) and keeps what the
    exercise was when it entered: its type, what cardio records, the units, and the steps of a weight. All
    of it is resolved then (`cardSettingsOf`, `packages/shared/src/workout/entry.ts`), so nothing in a
    running workout or in the history follows a later change of the library or of the app's settings.
  - A set has its place, its numbers and the time of its «Готово», which a later edit never moves;
    without it the set is not done. Its numbers are in the units of its card, so the set names none and
    every value is converted before it enters a card.
  - The places of the cards and of the sets are not unique in the tables: they are the commands' rule
    (`commands.md`, "Cards stay at positions 0..n-1").
- **Programs store differences only.** A program workout names the exercise as "A catalog
  exercise is referred to directly" says and stores only what differs from the library
  (requirements 3.2, 6.3). Each program keeps its own place in its round and the round's done
  and skipped workouts (requirements 5.1, 6.1). A finished workout names the program workout it
  started from by its permanent id, never by name (requirements 3.2 «История»).
- **The rest before a set is a fact of the set**, stored with it as requirements 5.3
  «Что записывается» says, never a statistic. A forgotten workout stores its pauses, which the
  duration leaves out (requirements 5.8).
- **The exercise note is a library field** (requirements 2.3); there is no workout note or note
  per workout card in the first version (requirements 9).
- **The number of workouts of an exercise is a statistic** (owner, 23 Dec 2026; requirements 3.2):
  SQL counts it from the history, and no row, on the server or on the phone, stores it. Offline the
  phone needs only whether the exercise has any finished workout (requirements 4.7), which the sets
  it keeps for «Прошлый раз» say (`offline.md`, "What the phone keeps").
- **A user merge** (requirements 4.10): every card and program workout that named the duplicate
  then names the chosen exercise, by its catalog entry or its own row (above); a past, running or
  program workout that had both keeps both cards, both naming the chosen exercise.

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
  reaches everything the user did not edit. The key to the catalog is plain (shared reference data).
- **The archive is rows of its own** (owner, 23 Dec 2026; requirements 4.9): `archived_exercises`
  (`packages/shared/src/model/archived-exercise.ts`) has a row of the account for each catalog exercise
  that is in the archive, and to bring one back deletes its row. It is not a column of `exercise_edits`:
  their row is written whole by every save, and an archived exercise need not be edited. The row stores
  no time of its own, since no requirement shows one. How an own exercise with workouts is archived
  comes with the workouts (step 9). The library leaves the archive out in one place, `libraryIn`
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

- **The delete of an exercise never cascades into programs, workouts or history.** Every key from a
  program or a card of a workout to `exercises` is NO ACTION, so a delete that missed a reference is
  refused by the server. A row that is a part of another one goes with it (a set with its exercise or its
  card, a card with its workout), and the command still names every one of them (`commands.md`, "Apply
  seam").
- **Archive, not delete,** for catalog exercises, own exercises with workouts and groups
  (requirements 4.7, 4.9; how it is stored: "The archive is rows of its own"). Catalog rows are retired, never deleted.
- **Everything else is deleted for real**: an own exercise without workouts, a program, a
  program workout, a workout, a set, a body-weight entry (requirements 4.7, 6.1, 6.2, 7.1; which
  of them have an "Undo" or a sheet: requirements 1 and those sections). Where an "Undo"
  follows, the inverse brings the rows back (`commands.md`, "Restore = the same create
  command"); there is no trash and no soft delete.
- **Account deletion** removes the account's rows and its sign-in on the server
  (`account.md`); nothing is kept for later anonymization.

## Statistics

- **Statistics are SQL's** (CLAUDE.md, "Who owns what"); the phone reads
  them when the server answers (`offline.md`). Views are security invoker.
