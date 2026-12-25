# Decisions — the file and the restore

What the user sees, each sheet and text: requirements 8.1; a cloud copy is the same file
(requirements 8.3; who keeps it: `account.md`). The rules below are what the implementation adds.
Nothing of it is built yet: step 16 builds the file, step 17a what an update of the app does to it.

## The file

- **What is in it.** Every table of the user's rows (requirements 8.1). Left out: the running
  workout and the draft of a past one (requirements 8.1); a session, a key, an id of the account or
  of the phone; what was set aside for «Вернуть как было»; the catalog (proposed), of which only the
  version is named. The list of tables is derived from the registry of row schemas, never typed
  again.
- **One format for the file and the cloud copy** (requirements 8.3): compressed JSON with the rows,
  the number of the format, the version of the schema and the version of the catalog (proposed).
- **The file is not encrypted** (requirements 8.1): a known limitation.
- **«Сохранить в файл» reads one consistent state** of the database. A closed system window is not a
  saved file: the app says «Файл сохранён» only when it was not cancelled (step 16a).
- **A released format is readable forever.** From the first install on (`platform.md`, "First
  install") a sample file of every released version stays in the tests and must open in every later
  version, with a newer catalog too. Every part that adds stored data after 16b proves "database →
  file → database" by value and by relation, not by count (`docs/acceptance.md`, standing proof 5).

## Security of the file

Owner, 25 Dec 2026. **Every file counts as a stranger's,** one loaded from the cloud too. This list
is the only home of these conditions.

- **The file is data only.** Nothing in it is executed. The names of tables and columns come from
  our schema, never from the file; an unknown key or table refuses the file. Its values reach SQL
  only as parameters. Checked on 25 Dec 2026 at `205b765`: the app's SQL is written that way
  already, and the app has no WebView, no `eval` and opens no link.
- **Limits before and while reading:** the size of the file; the size unpacked, where the unpacking
  stops at the limit; the number of rows; the length of every text. The numbers are named constants
  set from a measurement (step 16).
- **Every row passes its Zod schema, then the checks and references of a temporary database.** One
  bad row refuses the whole file.
- **No session, key or id of the phone** is in a file or in the data set aside; one found in a file
  is an unknown key, so the file is refused. A restore never touches the sign-in.
- **The server neither reads nor unpacks a copy.** It chooses the name and the folder by the account
  of the session, never the phone; the storage is closed to the public; it limits the size, the
  frequency and the number of copies and checks the right to write.
- **The session** is in the phone's secure storage (Keychain, Keystore), not in SQLite, and outside
  the system backup (step 19; `account.md`).
- **Proof:** a set of harmful files in the tests — SQL in a name, `__proto__` and unknown keys,
  foreign tables, an archive bomb, a million rows, a cut file, broken references, numbers out of
  bounds, a version from the future. Each is refused, and the rows of the phone and the sign-in are
  as before. Codex makes a separate security review of step 16.
- **Remaining risk:** a well-formed file with invented workouts. It changes the data of this phone
  only, and «Вернуть как было» is there.

## Restore, add mine, go back, erase

- **A restore is whole or nothing.** The file is read into a temporary database made by the
  migrations at the file's version and brought to the current one; only then the phone's data is
  replaced, in one transaction (proposed). An interruption at any moment leaves all of the old data
  or all of the new. Too little space, a refused file and a failure change nothing (requirements
  8.1).
- **A file newer than the app is refused** by its format, its schema (requirements 8.1,
  «Файл из более новой версии») or its catalog (proposed).
- **Restore and «Вернуть как было» come together** (step 16b): there is never a build that replaces
  and cannot go back. What the phone had is set aside first, whole; how long and what replaces it:
  requirements 8.1; the number of days is a constant of the app (requirements 8.2
  «Где задаются числа»).
- **«Добавить мои к файлу»** adds what requirements 8.1 lists. Two workouts are the same when their
  ids are. Rows with one id and different content (one own exercise changed on two phones) are never
  replaced silently; the rule for them is decided before step 16v.
- **A repeated restore of one file doubles nothing.**
- **«Стереть всё с телефона»** leaves the state of a first start; what was set aside goes too
  (requirements 8.1), and so do the snapshots made before a migration (proposed).
- **None of them is a command.** They never dispatch, are not undone by «Отменить», and none runs
  while a workout runs or a draft is there (requirements 8.1). An open «Отменить» is closed, the
  timers and the notifications are reset (proposed), and a button of an old notification changes
  nothing in the restored data (step 18).
- **A started upload of a cloud copy is cancelled** by a replacement, a return and an erase (step
  20).
