# Decisions — data on the phone

The phone's SQLite database is the only store of the user's data (CLAUDE.md, "Who owns what"). What
the user sees of it: requirements 1 and 8.1. What each entity holds: `data-model.md`; the file and
the restore: `backup-file.md`.

## The database

- **What the phone keeps.** Every row the user made, the whole history included; the catalog; and
  service rows that are not the user's history: the current timer (`workout-screen.md`), the draft
  of a past workout (requirements 7.1) and what was set aside for «Вернуть как было»
  (`backup-file.md`). Numbers that follow from the rows are not kept (`data-model.md`,
  "Statistics").
- **One `tally.db`,** opened with expo-sqlite's synchronous API (appliers read synchronously), WAL
  journal. The app, the tests and the temporary database of a restore open through one function
  ("Opening").
- **The database refuses what is wrong:** a value outside its domain, a reference to
  a row that is not there and a duplicate, also when the write goes past the commands. A command
  still refuses first, with a reason the screen can say. The checks, keys, references and unique
  indexes are generated from the Zod row schemas (`data-model.md`, "Table shapes have one owner").
  What needs several rows or the meaning of a type stays the command's rule.
  - A constraint is held against the later steps before it is added, so that none has to be taken
    back: after a merge one exercise stands in a workout twice (requirements 4.10); the
    draft of a past workout is neither running nor finished, and a workout recorded later has no
    time of its start (requirements 7.1; `data-model.md`, "A workout is a row"); a finished workout
    outlives the deleted program it came from (requirements 6.1).
  - The rows of one command are checked as a whole: the references are deferred to the end of the
    transaction, and the writer deletes before it writes and children before parents, so the order of
    its list never makes a right command fail.
  - A new row is inserted and never takes the place of another: an id that is already there refuses the
    command (`ROW_CHANGE_OP.Insert`), and so does a change that names another row than the one it writes
    (`mergeRowChange`).
- **The first settings row is a system write.** The first start writes it
  (`apps/mobile/src/lib/runtime/first-settings.ts`), with the phone's language (requirements 8
  «Язык») and the defaults of `DEFAULT_SETTINGS`, never through dispatch.
- **System writers never dispatch.** They are the first settings row, the shipped catalog, the
  migrations, and the restore, «Вернуть как было» and the erase of `backup-file.md`. They write
  through helpers of their own and have no inverse command.

## Opening

One function opens a database (`openDatabase`, `apps/mobile/src/lib/db/open-database.ts`). Before it
knows that the database is whole and not newer than the app it writes nothing to it
(`checkDatabase`, `apps/mobile/src/lib/db/check-database.ts`).

- **The order.** The sizes of the files, before SQLite sees them: SQLite deletes a journal whose
  database is missing or empty, and the last changes are in it. Then the version; then a check of
  the whole file (`quick_check`), without which a file with a broken page inside opens as a sound
  one; then the journal mode and the migrations. The enforcing of the references, which SQLite
  leaves off on each connection, is turned on and read back.
- **A database with a journal is checked as a copy** (owner, 26 Dec 2026: the more reliable way).
  SQLite folds the journal into the database when the last connection closes, into a broken one too,
  and deletes it. The app is mostly killed and not closed, so most starts have a journal: the copy
  costs about 60 ms for 4 MB (measured on an emulator) and is deleted at once. Without one, for
  want of room say, the check reads the database itself, and that is reported.
- **Connections.** Every opening is a connection of its own, never the one expo-sqlite still holds,
  and one that is not used is closed with nothing left open in it.
- **A database newer than the app is not opened, and a damaged one is never replaced by an empty
  one.** Its files stay byte for byte as they are, but for a check without a copy. What
  the user sees: requirements 1 «Данные на телефоне не открываются». Damage is what SQLite itself
  calls so, or a check that finds something; any other failure of a start keeps the general screen
  with its reason.
- **Damage that is found while the app runs** stops every command and shows the same screen.
  «Повторить» first reads the database through a second connection, beside the open one, and only
  when it is sound closes that one, which folds the journal, and opens the database anew
  (`checkOpenDatabase`). A copy would not show what is broken in the journal, and the open
  connection would fold it. Each time the database is refused is one report, with SQLite's code,
  made where the runtime fails and not by each command that meets it.
- **SQLite's result code decides what damage is,** never its text, so every statement goes through
  the prepared path of expo-sqlite: `execSync` says a failure without its code.
- **What the check does not see:** a reference to nothing, an index that does not match its table, a
  wrong value within its domain, and a journal broken in the middle: SQLite reads it up to there, as
  one whose last write was interrupted. The full checks run around a migration (step 17a) and a
  restore (step 16b).

## Migrations

- **They run at the start of the app,** versioned by `PRAGMA user_version`, each in its own
  transaction (`apps/mobile/src/lib/db/migrate.ts`); a second run changes nothing. A shape change
  edits the row schema and runs the generator (`.claude/rules/state-model.md`, "Local table shapes
  are generated").
- **Until the first install** (`platform.md`, "First install") migration 1 is rewritten in place. An
  install that already ran it needs a clean install when a table the app uses changed; no code handles
  that case. One that only lost a table opens as it is.
- **From the first install on a released migration is frozen** and new ones are only added (step
  17a). A migration of the user's tables reads neither the catalog nor the service tables
  (proposed), so it gives the same result over a database and over a file.
- **A migration that rebuilds a table runs with the references off,** switched before its transaction,
  and `foreign_key_check` finds nothing before it is committed (step 17a). With them on, which is how
  the app opens a database, `DROP TABLE` deletes the rows first, and theirs in the other tables go too:
  the sets of every workout, without an error.
- **A complete snapshot is made before a migration,** what is still in the journal included, and the
  way back to it is proven (step 17a). What was set aside for «Вернуть как было» goes through the
  same migrations. Proven for skipped versions, an interruption and too little space.

## The catalog

- **The catalog ships inside the app** and changes only with it (requirements 2.3), from the shared
  package (`packages/shared/src/catalog/`). The ready programs ship the same way (step 11) and are updated with the app
  (proposed). So the first launch needs no network.
- **The catalog on the phone.** A start stores the shipped catalog when it is newer than the stored
  one (`storeShippedCatalog`, `apps/mobile/src/lib/db/catalog-store.ts`), retired exercises included
  (`data-model.md`, "The catalog's source owns retirement"); otherwise it only reads the stored
  version. That version is the newest stamp of the stored exercises, so it moves only in the
  transaction that writes them.
- **The catalog on the screens.** The screens read it from memory, never from SQLite: a store of its
  own beside the app store (`apps/mobile/src/lib/store/shown-catalog-store.ts`), since no command
  writes it. A start fills it (`readCatalog`, one statement per table) and not the first opening of
  the library: every tab that shows an exercise needs the names, and a screen never waits for them.
  It holds every language, so a change of the language reads nothing, and the retired exercises,
  whose names a card may need; the library leaves those out (`everyExercise`,
  `apps/mobile/src/features/library/lib/library.ts`). The user's edits are rows of the app store,
  and the two meet only in `exerciseAsEdited` (`data-model.md`).

## Errors

- **Loud errors.** A failure nothing else surfaces goes to one sink
  (`apps/mobile/src/lib/errors/error-sink.ts`), once per incident: a local write that threw, a start
  that failed, a database that is refused, a catalog that could not be stored, a migration, a restore. `dispatch` never throws;
  what each failure of a gesture leaves: `.claude/rules/state-model.md`, "One gesture = one
  transaction".
- **Only what has to be fixed goes to Sentry** (owner, 26 Dec 2026: little noise, only the
  important; how, below, is proposed). The rest of the sink's reports stay in the log of the phone:
  - sent: a crash, a render that threw, and a failure after which data may be lost or wrong or a
    function does not work (those named above, rows that do not belong together);
  - not sent: what the app expects and answers itself (a refused command, a file it does not open,
    a dialog the user closed, no network) and what spoils no function (a font of the preview);
  - the same failure (one kind, one operation, one cause) is sent once per start of the app, however
    often it repeats; another operation or another cause is another failure, of the same kind too.
    The log of the phone keeps every one;
  - no performance traces, statistics of sessions, screenshots or recordings; with a report go its
    kind, the stack and the versions of the app and of the system, besides what the protocol of
    Sentry itself needs. No user and no id of one, and not the touches or the lines of the log
    before it, which may name an exercise. This holds for a crash of the native side too, which the
    filter of the JavaScript side (`beforeSend`) does not see.

  Whether a kind is sent is said once, where the kinds are declared
  (`apps/mobile/src/lib/errors/constants.ts`), so a new kind has to choose. What of a report leaves
  the phone is named field by field (`report-event.ts` beside it). The message of an error is
  not among it, since it may hold what the user typed: the type, the operation and the stack say what
  broke. A crash of the native side does not pass through that file: its message and what the native SDK
  adds by itself (the id of the installation, the city, the time zone, the language) reach Sentry and are
  removed there by the rules of the project (`docs/setup.md`, "Sentry") before anything is stored. The model of the phone and the numbers of its state (memory, battery, screen) stay, since
  Sentry removes them by no rule; they name nobody. A filter in the native code would keep all of it on
  the phone; it is not built, since a native message holds text of the system, not of the user.

- **A report carries no data of the user:** no row, no name of an exercise, no note, no address. The
  reports and the updates of the app do not go to our server and stay on for Free.
