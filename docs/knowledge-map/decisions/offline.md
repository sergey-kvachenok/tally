# Decisions — offline

The app works fully without the network from the first launch (requirements 8). What the user
sees without it: requirements 1 (an inactive action names its reason), 7 «Без сети» and 8. The
account and the erase: `account.md`.

The rules below are the target per the requirements. The code has today: dispatch and the
outbox with its refusal mark (`apps/mobile/src/lib/db/outbox.ts`); work before the account and
the first binding to it (`account.md`, "The account appears with the network"); what starts a
sync pass ("When the phone syncs"); the pass (`createSync`,
`apps/mobile/src/lib/sync/sync-pass.ts`): the binding, the registration, the send through the
one way to the server (`apps/mobile/src/lib/sync/server-call.ts`), the shared answer rules, the
one classifier and the reports, proven by tests (`phone-to-server.test.ts` and
`phone-first-binding.test.ts` against the SQL); «Повторить», «Убрать» and its «Отменить»
(`apps/mobile/src/lib/runtime/refusal-actions.ts`; `phone-refusal.test.ts` against the SQL) with
the plaque that offers them; the catalog with its fetch ("The catalog on the phone"); the runtime
that assembles it all (`apps/mobile/src/lib/runtime/create-runtime.ts`); on the server, the write path below ("Server
dispatcher", "Row changes", "Refusal mapping", "Devices": `apply_commands`,
`supabase/migrations/0005_write_path.sql`) and the registration. Not built yet, each landing
with its step (until then an agent keeps the present behaviour working and extends none of it):

- on the server, `sync_pull_bound()`;
- the account load and the later fetch it needs (step 20): the only rows of the account that reach
  the phone are the copies «Убрать» reads (`apps/mobile/src/lib/sync/server-rows.ts`);
- the ready programs, their shipped copy included;
- the `moved` and `deleted` answers (`outcome-class.ts` has no such class).

## Rules

- **Source of truth** is Postgres state tables; `command_log` is audit and analytics raw
  material, never state.
- **What the phone keeps** (SQLite, expo-sqlite): the library (the catalog copy, the user's
  changes over it, own exercises and groups), programs, settings, the running workout, the sets
  that «Прошлый раз» reads (requirements 3.2), the last body weight (requirements 7) and what it
  has not sent. It keeps no statistics, no history views and no copy of the server's
  «Лучший раз»: those are read from the server when it answers (`data-model.md`, "Statistics"). The
  exercise catalog and the ready programs ship inside the app as text, so the first launch
  works offline; pictures or videos, if they ever come, are network only.
- **The catalog on the phone.** The app ships `supabase/seed/catalog.json` itself, and a start stores
  it when it is newer than the stored catalog (`storeShippedCatalog`,
  `apps/mobile/src/lib/db/catalog-store.ts`), retired exercises included (`data-model.md`, "The catalog's
  source owns retirement"); otherwise the start only reads the stored version. The
  stored version is the newest stamp of the stored exercises, so it moves only in the transaction that
  writes them. What the server changed since is fetched without an app update (`fetchCatalog`,
  `apps/mobile/src/lib/sync/catalog-fetch.ts`): the exercises stamped above the stored version, each
  with its names and synonyms, in one request. The answer is taken whole or not at all. One with fewer
  rows than the server counted (a row limit), with an exercise that is not whole (a name missing in a
  language, a row that names another exercise), or with a row this version of the app cannot read (a
  type or a language added later), changes nothing and is reported: the phone keeps the last catalog it
  knows whole and loses no row, since its version stays, and the update of the app that knows the new
  row brings it. It is fetched once for a start and once for each return to the foreground, after a
  pass that got through or that a refused change holds (`apps/mobile/src/lib/runtime/catalog-refresh.ts`):
  by then what waited is sent and a new phone has its account, a phone with nothing new pays one empty
  answer, and no timer of its own is needed. The fetch belongs to no pass: nothing waits for it, its
  failure is no failed sending, and the next start or return tries again. Without a network that is all;
  any other failure is reported once per incident.
- **The catalog on the screens.** The screens read the catalog from memory, never SQLite: a store of
  its own beside the app store (`apps/mobile/src/lib/store/shown-catalog-store.ts`), since it is not
  the user's and no command writes it. It holds every exercise in every language, so a change
  of the language reads nothing; a retired one is there for its name, which a card of a workout may need
  (`data-model.md`, "The catalog's source owns retirement"), and the library leaves it out
  (`everyExercise`, `apps/mobile/src/features/library/lib/library.ts`). It is filled by a start, right after the shipped copy is stored if it
  has to be, and by a fetch that changed the stored catalog, which reaches an open screen at once
  (`readCatalog`, `apps/mobile/src/lib/db/catalog-store.ts`: one statement per table of the catalog).
  When reading what a fetch stored fails, the screens keep the catalog they have and the next return
  reads it again, with a network or without one (`catalog-refresh.ts`); it is reported once.
  The user's edits of its exercises are rows of the app store as every other of theirs, and the two
  meet only in `exerciseAsEdited` (`data-model.md`): the library makes its list of both once per
  catalog, rows and language (`apps/mobile/src/features/library/lib/library.ts`).
  A start reads it and not the first opening of the library: the names are needed by every tab that
  shows an exercise, and a screen never waits for them.
- **Queue.** Every change applies locally first, then enters the outbox. A command whose applier
  changed no row succeeds and ends there: it enters no outbox, is not counted and wakes no sync
  (`apps/mobile/src/lib/store/dispatch.ts`). A change is sent only while
  the network and the session are there and no refusal is open (requirements 8: one "not
  sending" state with three reasons). The unsent count («Не отправлено») is the waiting changes:
  a refused change is counted on the refusal plaque instead (requirements 8). It is shown only
  while the last sync pass that ended had failed, a hold included (`SyncStatus.isStalled`,
  `apps/mobile/src/lib/store/app-state.ts`): a change that is sent at once never shows it, and a
  pass that stopped because the app left the foreground changes nothing. That fact is not
  stored: after a restart the first failed pass brings the line back. The user's decision about
  a refusal does not hide the line either: the changes that waited before it stay counted, the
  retried ones with them, until a pass sends them all. When none waited, the retried change
  shows no line unless its sending fails. While an undo holds the sending ("The user decides
  about a refusal") the line gives the network as the reason, though it is the undo that is
  waited for: for those seconds no other wording exists. Batches go to `apply_commands`, applied
  as "Server dispatcher" says. A batch holds at most `OUTBOX_BATCH_SIZE` commands and
  `OUTBOX_BATCH_BODY_BYTES` of envelopes (`apps/mobile/src/lib/sync/constants.ts`; a larger
  envelope goes alone); a send answered 413 or 5xx, or not answered, halves the next batch (down
  to one command) and each delivered batch (one whose answer the shared answer rules accept)
  doubles it back; halving follows the attempted batch and its status, whatever the answer is
  classed as. A single command answered 413 (a gateway can refuse before SQL) is held and
  reported, not sent again in a loop.
- **When the phone syncs** (`apps/mobile/src/lib/sync/sync-engine.ts`). A dispatch, the start
  of the app and its return to the foreground wake the sync. One pass runs at a time; a wake
  during a pass gives one more after it. A pass that failed on something another try may cure
  is tried again after a backoff that starts at `SYNC_RETRY_BASE_MS`, doubles with each failure
  in a row up to `SYNC_RETRY_MAX_MS` and starts over once a pass got something done. A wake
  from a dispatch never runs ahead of a backoff or of a hold ("One place classes a server
  answer"); a start, a return to the foreground and the user's decision about a refusal do, and
  nothing else checks a hold again. The network coming back starts no pass: the phone knows
  whether there is a network (`apps/mobile/src/lib/network/watch-network.ts`) only for what a
  screen offers and says, so the longest backoff is about how late the sync notices, in the
  foreground, that it is back. In the background nothing starts, no retry waits, and a pass
  still running stops before its next sign-up, registration or batch: after it read the session,
  right before the request. That is no failure: it is neither reported nor does the backoff
  grow. supabase-js reads its own session once more after that check, which is not made again. A
  phone with nothing to do has no timer pending.
  `dispatch` only notes the wake: the pass starts later, outside the gesture, whose transaction
  may still roll back.
- **Send order.** The phone sends in the order the server applies a batch ("Server dispatcher":
  `clientTs`, then position): by `clientTs`, then by dispatch order, a sequence number the outbox
  hands out and never reuses (`OUTBOX_SEND_ORDER`, `apps/mobile/src/lib/db/schema/local.ts`). So the
  commands the server applied are a prefix of what was sent, which the shared answer rules rely on
  (`validateAnswer`, `packages/shared/src/commands/answer-rules.ts`), and the phone's queue replayed
  on the server ends in the phone's rows. The `clientTs` of a change is the wall clock's time, but
  never earlier than the last one the phone issued (`clientTsAt`,
  `apps/mobile/src/lib/db/client-ts.ts`; the first settings row's too), remembered over a restart in
  the transaction that writes the change (owner, 23 Dec 2026). So a clock that went back never puts
  a later change before an earlier one: changes made until the clock catches up carry the same
  `clientTs` and keep their dispatch order. A time that is a fact, when a set was done for one, is
  never the `clientTs`: a payload takes it from the wall clock (`PayloadContext`,
  `apps/mobile/src/lib/store/dispatch-types.ts`).
- **One place classes a server answer** (`SYNC_CLASS`,
  `apps/mobile/src/lib/sync/outcome-class.ts`; each class backs off or holds). An answer is
  settled only once the shared answer rules accept it (`validateAnswer`); its applied prefix (a
  duplicate too) leaves the outbox and its terminal outcome is recorded in the same
  transaction; a refusal is reported before the store's counts are read again, and every pass
  starts by reading them, so a failed reading is made up for. A server error (`apply_failed`,
  any failed request: network, timeout, an error status, an answer the rules refuse) keeps the
  command where it is: the pass stops there and is retried with a backoff. Reports are once per
  incident (a phase, the queue head, the kind it is reported as: `incident-reporter.ts`), and
  an incident ends when its condition does. How each class is reported is its policy
  (`CLASS_POLICY`): the failed sends that only wait for another try are counted for the command
  the queue waits on, and after `STUCK_HEAD_REPORT_AFTER` in a row it is reported as stuck;
  everything else, an answer the rules refuse included, is reported at once. A failure of the
  binding, of the registration or of the session is not the command's: it is reported at once
  too and never counted against it. A refused command found waiting at start is reported once.
  A call refused for want of the stored user's session is the session's loss (below); a token
  the server refuses while the session still holds it is held and reported, never resent in a
  loop. `moved` and `deleted` erase the phone (CLAUDE.md, "Invariants"; `account.md`). Any
  other refusal is a rule refusal: the command stays in the outbox with its refusal reason
  (`outboxRowSchema`, `apps/mobile/src/lib/db/schema/local.ts`) and its rows (nothing
  overwrites them), and nothing is sent while it waits. An outbox row whose columns do not
  parse, or whose envelope is not the command they name, is local corruption: held and
  reported, nothing sent. A statement SQLite failed is not: the pass stops and is tried again.
- **The user decides about a refusal** with «Повторить» and «Убрать» (requirements 8; a count,
  no list; both need the network and the session). "Retry" clears the refusal mark and sends
  the refused commands again, each at its own place in the send order and under a new command id
  given in one outbox transaction (the same after a sign-in that resends a refused change), so the
  server evaluates it anew and its log keeps the refusal; a command sent without an answer keeps
  its id. "Discard" reads the server's copies of the rows the refused commands wrote; then, in one
  transaction, it writes the copies, replays over them in send order the row changes of the
  commands still in the outbox, and removes the refused commands. The replay is what the server
  will do with those commands, so the phone's row is the server's once they are sent and nothing
  has to be fetched later: with one settings row, a waiting change that wrote the row of the
  refused one is the usual case. A row missing from a complete answer (as many rows as the server counted, read with the stored user's
  token) is one the account has not: the refused command made it, so it goes from the phone, with
  nothing replayed over it unless a waiting command writes the whole row. That is why a command that
  writes a row an earlier waiting one may have made writes it whole (an upsert; `commands.md`, "The
  form of an own exercise is one command"): on the phone and on the server it then makes the row again,
  while an update of it would write nothing. Of a table whose rows no command makes (`TABLE_OPS` has no
  upsert: the settings) the account has every row the phone has, so there a missing row is an
  incomplete read. Limit: a waiting save does not know the sets a refused save before it had deleted;
  «Убрать» brings them back, on both sides alike, and the user deletes them again. Such a set keeps its
  old values also when the waiting save changed the type; the form leaves out what the type does not
  record when it opens (`openedSets`, `packages/shared/src/exercise/exercise-form.ts`), so it can be
  saved. Over a waiting save of `EXERCISE_SETS_MAX` sets it is one set too many, and the form is refused
  until the user deletes one. Limit: a form open while «Убрать» still reads, or while its «Отменить» is
  offered, does not know a set either of them brings back; saving it then deletes that set, one the user
  had deleted or added in the refused change. A waiting delete of the exercise does not
  name such a set either, but the server deletes every set with its exercise (`TABLE_CASCADE`), so «Убрать» does not write
  the copy of a set whose exercise a waiting command deletes. Limit: when the server refuses that delete
  too, the next «Убрать» brings the exercise back without that set, which the server still has. Limit: when an exercise was taken out of the archive,
  the server refused that, and it was archived again meanwhile, «Убрать» would give the exercise a second
  row in the archive; it changes nothing and says it failed, and «Повторить» sends both; of a group in the
  archive the same. When the creation of a group was refused and discarded, the exercises put into it
  stay on the phone and are listed without a group (`listOf`, `packages/shared/src/exercise/groups.ts`);
  their form opens without one, and a save names none. The server has no such group, so its key refuses
  the command of such an exercise: it becomes a refused change of its own, and «Повторить» or «Убрать»
  decides about it. A new order of the groups that writes the place of that group is refused by the
  server the same way, as a whole (one that only names the group, and moves others, is not); «Убрать»
  puts every group back to the place the server has. An order is only the places it changed: when a
  refused one is discarded while a later one waits, the places of the later stay over the server's, two
  groups may be at one place (then they stand by their keys), and the user drags again; the next order
  gives each a place of its own. Limit: a refused creation of a group that was renamed while it waited
  comes back without its place and stands last, and a group created after it stands before it, until the
  next drag; an exercise created in it before the rename is refused, and «Повторить» is
  refused too: its command goes before the one that then makes the group. To keep it the user saves it again
  and only then discards its refused creation. Limit: the sets
  «Убрать» brings back can add up to an exercise far beyond `EXERCISE_SETS_MAX`; with a long note the restore of its delete, or
  of the reset of a catalog one, then passes the cap of an envelope (`cmd_max_envelope_bytes()`) and the server refuses it. Limit: the restore of
  an exercise deleted with its sets in the running workout passes the same cap from 79 of those sets on
  (measured 24 Dec 2026: 16 cards, 5 sets in the library, no note; from 41 with 50 sets in the library and
  a note of 300 letters). Two running workouts are never on the phone: where «Убрать» or its «Отменить»
  would make a second one, of a refused finish while the next workout runs or of a removed start once
  another was made, the index of the phone's table refuses (`data-model.md`, "A workout is a row"), so it
  changes nothing and says it failed. Limit: the cards of a workout
  are not numbered anew. The card of a refused delete returns to the place an exercise added meanwhile has
  (the two stand by their keys), and a refused exercise leaves its place empty; the «Отменить» of a delete
  made then may put its card on the other side of a neighbour. Limit: once a refused start is discarded, the server has no such
  workout, so every later change of it is refused as well, one after another, and the cards that
  waited stay on the phone, shown nowhere; after a discarded finish the changes made since are refused the
  same way where the server's copy of the workout does not take them. A read that fails or is incomplete changes nothing, and a toast says so; the
  same when the refused commands are no longer the ones it was made for, or a command that held
  one of the rows left the outbox during the read. Phone-only rows are never asked of the server.
  The "Undo" of a discard (`UNDO_WINDOW_MS`) puts the rows and the refused commands back
  exactly, in one transaction. It lives in the toast only: a killed app has none. What waited
  may have been sent meanwhile; it is not sent again. The undo changes nothing and says so when
  it would lose something: the row was edited after the discard, or a waiting command wrote a
  field a refused one wrote too and a batch was handed to the server since (sent again, the
  refused change would win on the server over the later one). So in that last case the sending
  waits: the hold the refusal had put on the queue goes on while the undo is offered, and ends
  with it or at once when the undo is used. The app's return to the foreground still sends
  earlier; then the undo refuses, as above. Any pass that starts inside the window ends the
  wait: what follows is what that pass found (a new refusal, a backoff), and neither the end of
  the window nor an undo that failed runs ahead of it. After every other discard the sending
  starts at once.
- **System writers never dispatch.** Pull (the account load, below), the fetch of rows written
  later, the catalog ("The catalog on the phone"), the binding to the account (`account.md`) and the session checks write SQLite and the
  store through the sync layer's own write helpers, never through `dispatch`. The sync-queue
  gestures ("Retry", "Discard" and its "Undo") are the one exception among user gestures to
  "user-initiated changes go through dispatch" (CLAUDE.md, "Invariants"): they change the
  outbox and bring back server copies, are never sent, and write only through those helpers;
  the "Undo" of a discard restores what it took instead of dispatching an inverse.
- **Losing the session.** A stored user whose session is gone (none persisted, another user's,
  or supabase-js dropped it after a refresh it could not use) stops sync (no send, pull or
  discard); the app keeps working, changes wait, and the loss is reported once. A session that
  could not be refreshed for lack of network is not a loss: it is checked again before the next
  send. Recovery is the user's sign-in (`account.md`), never a silent new sign-in.
- **Every server call carries the stored user's session.** Without it supabase-js would send the
  anon key and RLS would answer "no rows", which a discard or a later fetch would read as "the
  server has none". So the app's one way to the server takes, before every call, the access
  token of the persisted session when it is the stored user's and sends it itself as
  `Authorization`. A session that changes after the check changes nothing in that request: it
  carries the token that was checked, which the server may accept or refuse, and neither the
  anon key nor another session's token replaces it. Without that token nothing is sent and the
  call fails, never an empty success: with no session of the stored user it is the session's
  loss ("Losing the session": held); with a session that could not be read now it is an
  unreachable server (tried again). A token the server refuses is checked against the session
  once more (`callServer`, `readRows` and `readRowsAbove`,
  `apps/mobile/src/lib/sync/server-call.ts`);
  what each result does to the queue: "One place classes a server answer". The Supabase client does not refresh a token
  by itself (`apps/mobile/src/lib/sync/create-supabase-client.ts`): an expired one, or one about
  to expire, is refreshed by the read of the session before a call, so an idle phone keeps no
  timer of the client's either. That refresh belongs to the read: a pass still running when the
  app leaves the foreground may make it, though the call after it is not sent.
- **Every call to the server settles.** The Supabase client's fetch (`withRequestTimeout`)
  gives each request `REQUEST_TIMEOUT_MS` for its headers and its whole body (PostgREST and the
  auth refresh alike), and every awaited supabase-js call (the session's auth calls, an RPC, a read
  of rows),
  which can stall outside fetch too, gets the same deadline (`withinDeadline`; both in
  `apps/mobile/src/lib/sync/request-timeout.ts`). A check of the stored session is one such
  call, its second read after a refused refresh included, before an RPC and after a refused
  credential alike. An RPC gets its deadline's signal, and a request whose signal is already
  aborted never reaches fetch: supabase-js reads its own session before it builds a request. A
  request that still leaves late carries the same command ids, which the server's log answers
  as duplicates (`commands.md`, "Idempotency"); nothing more guards it. On expiry a request is
  aborted (the fetch wrapper hands its signal to fetch); an awaited SDK call is not aborted,
  only the wait for it ends, and a late answer is ignored (what a late sign-up stored is not:
  `account.md`, "The account appears with the network"). Either way the call fails like the
  network: a dead link never hangs a sync pass (a timed-out refresh keeps the session:
  unreachable, not signed out).
- **Conflicts.** Last write wins (`data-model.md`). A server row that reaches the phone (a
  pull, a discard, a later fetch) wins over the phone's row, a clash on a natural key
  included, except a row an outbox command (waiting or refused) wrote: that row is never
  overwritten while the command is in the outbox. The user's "Discard" is no exception to what the
  rule protects: it takes the refused commands out with their rows, and the changes of the waiting
  ones are replayed over the copies ("The user decides about a refusal").
- **Other phones' commands never replay here.** What another phone changed reaches this phone
  only as server rows (the account load); its commands are never read, subscribed to or
  applied on this phone.
- **Pull** loads the account's rows into the phone (sign-in into an existing account,
  transfer, sign-in after a sign-out). It reads `sync_pull_bound()` once (the start of the oldest
  open transaction, or now) and reads strictly before it; each table after its own cursor,
  keyset-paged by `(updated_at, key)`, never by offset. Three obligations come with the pull
  (target, step 20): `sync_pull_bound()` floors its cutoff to the stored precision with
  `public.stored_instant()`, because `updated_at` is cut to it and a cutoff inside a stamped
  millisecond would let a pull pass a row an older open transaction commits later in that same
  millisecond; and the phone converts the server's timestamp text (PostgREST writes an offset
  and may drop trailing zeros) to the form of `timestampSchema` before it stores it; and an own
  exercise and all its sets become visible on the phone in one commit, since an open form of it saves
  the whole list and deletes the sets it has not (`commands.md`, "The form of an own exercise is one
  command"). Until then no path leaves an exercise without its sets: the form's own commands and
  «Убрать» write them in one transaction, the binding changes only their owner, and a form refuses
  to open without any. A row an outbox command (waiting or refused) wrote is never overwritten
  (Conflicts). A row not written (held by an outbox command, or refused by SQLite: reported
  once) is remembered on the phone and fetched again by id on every pull and flush until
  written. A read that fails, or ends empty or partial for any reason but the server's complete
  answer, deletes no local row.
- **A fetched copy never undoes a confirm.** Pull and a later fetch read the rows outbox commands
  hold before they fetch; those rows stay held at write time even if a flush confirmed the command
  meanwhile, and are fetched again later. A discard reads which waiting commands hold its rows
  before it fetches too, and changes nothing when one of them left the outbox meanwhile: its copy
  may be older than the confirm, and the user can tap again.
- **Server dispatcher.** `apply_commands` (SQL, security definer, caller = `auth.uid()`, called
  as a PostgREST RPC) is one transaction per call, and each command it applies has rollback
  boundaries of its own inside it (owner, 17 Dec 2026; which ones: below): a rule refusal keeps
  the commands applied before it, and a temporary failure rolls the whole call back. It first takes the account's lock (`commands.md`, "One user's batches
  never interleave") before it reads its argument, which also serializes every copy of one
  command id: a resend waits for its
  original, then reads the log. It orders the batch by `clientTs`, then position. A command it
  cannot order (not an object, over the size cap of `commands.md`, "Envelope", measured before
  any key is read, or a `clientTs` other than the shared `timestampSchema`) goes first: it is
  refused `invalid_payload`, unlogged, before anything applies. Every other command is decided
  when the order reaches it, never ahead of the commands before it, in this precedence: a field
  the log cannot hold (`cmd_loggable`, `supabase/migrations/0005_write_path.sql`: every envelope
  field the log keeps in a column of its own, checked raw):
  `invalid_payload`, unlogged; a device the caller has not registered: `device_not_registered`,
  unlogged; a logged id (`commands.md`, "Idempotency"): the stored result, before its row changes
  are read, kind and payload compared raw (a payload left out is not a null one); then its
  content and row changes and its log row, in two rollback boundaries, one inside the other. The
  outer one holds the content's writes and the log row: applied, both are kept together. The
  inner one holds only the content's writes: a refusal of its data ("Refusal mapping") undoes
  them, and the refusal's log row is then inserted inside the outer one: refused
  `invalid_payload` and logged, nothing of its content kept. Any other failure but a temporary
  one, the insert of either log row included, undoes the outer one: `apply_failed`, unlogged,
  with the command's writes undone and the commands before it kept. One boundary could not both
  keep a refusal's log row and undo the writes before it. The `command_log` row is inserted
  once, with its final result, and commits with the state. The first command not applied stops the batch: the
  rest wait (requirements 8, «Сервер не принял изменение»). Each outcome names the command's
  position in the batch (`index`) and its id as the text it was sent, whenever that was a string,
  or none (`@tally/shared/wire`).
- **Row changes.** Every envelope carries `changes` (the `RowChange[]` its shared applier
  wrote), applied by `apply_row_changes`; the kind and the source are audit only (an unknown
  string of either is recorded, never refused). Tables
  and ops: the server-owned allowlist `cmd_row_change_tables()`, from which the client's table,
  key and operation metadata is generated (`.claude/rules/supabase.md`). Keys are camelCase columns of
  the table; `createdAt`, `updatedAt` and generated columns are ignored; `userId` is the
  caller's; a named `id` equals the
  change's; each change's `clientTs` is the command's. A client's JSON is checked against the
  generated map of the wire keys (`supabase/schema/wire-fields.ts`) before anything converts it:
  the keys its operation's form permits and requires, each value of its field's JSON type, form
  and nullability, never coerced. On a table keyed by its owner column, a change that names
  another account's row is refused before any row is read, whether that row exists or not; on a table
  keyed by `id`, one that names an id another account holds is refused, and a reference to a row of
  another account is refused by the composite key. Rows
  merge by the last-write-wins rule of `data-model.md`. The command is atomic. The envelope's size
  cap: `commands.md`, "Envelope".

  An upsert names every field of the row, an update the ones it changes; a row an upsert makes gets
  the column defaults under its fields; an update or a delete of a row the caller has not writes
  nothing. The rows are written in the order of the tables' depth in the foreign keys, read from the
  catalog (`cmd_row_change_targets()`): the deletes first, children before parents, then the writes,
  parents before children, whatever the list's order; the changes of one row keep their list order,
  and what precedes its delete is not written. Each write is a statement of its own, never one per
  table: every value sent then meets its column's type and checks, an overwritten one too. A command
  is one gesture, so the statements are few; a set of an exercise is a row
  (`EXERCISE_SETS_MAX`). The phone's SQLite checks no references (`platform.md`, "Local database"),
  so it needs no order.

- **Refusal mapping.** SQLSTATE classes 22/23 (casts, checks, keys) become `invalid_payload`
  (logged); a unique violation of `workouts_active_idx` is `active_workout_exists`. Temporary
  classes 40, 53 and 55P03 are raised again: the batch fails and the phone retries. Anything
  else is `apply_failed`, never logged, so a resend applies. A command the log cannot hold is
  refused `invalid_payload`, unlogged ("Server dispatcher": over the size cap, a `clientTs` other
  than the shared `timestampSchema`, or a field the log's columns cannot take). Errors the call
  raises carry their SQLSTATE and a fixed message, never SQL detail. The codes are
  `SERVER_REFUSAL` (`packages/shared/src/commands/refusal.ts`); the phone retries `apply_failed`,
  registers again on `device_not_registered` ("Devices") and treats every other code as a rule
  refusal. `register_device` raises instead of answering a code: arguments it refuses carry the
  one SQLSTATE `REGISTRATION_REFUSED_SQLSTATE` (`packages/shared/src/commands/wire.ts`), on which
  the phone holds the registration; any other error it raises is tried again, once the stored
  user's session is ruled out as the cause ("Every server call carries the stored user's session").
- **Devices.** Every command's `deviceId` must be a registered phone of the caller
  (`devices`), else `device_not_registered`, unlogged. The phone registers through
  `register_device` (`account.md`) before its first send (remembered per user, durably:
  `apps/mobile/src/lib/sync/registration.ts`); a `device_not_registered` answer re-registers (a
  durable "register again", which sends no first row) and resends that command and the ones
  after it, once per command and process run (a restart renews it); a second one is a rule
  refusal.
- **Loud degradation.** Every sync failure nothing else surfaces goes to one sink
  (`apps/mobile/src/lib/sync/report-sync-error.ts`, `SYNC_ERROR_KIND`): a local apply that
  threw, a runtime that did not start, a sync that could not be woken by a dispatch, and each
  sync incident (above); a retry, a discard or its undo that failed on the phone's own
  data, and a read of the server's copies that failed on anything but the network, report there
  too; pull does once it is built.
  `dispatch` never throws (`local_apply_failed`).
- **The first settings row is a system write.** The phone writes its first settings row at its
  first start (`apps/mobile/src/lib/runtime/first-settings.ts`), never through dispatch, and keeps
  it as the registration's seed in the same transaction; the server gets it only through
  `register_device` (`data-model.md`, "One write path").
- **Local deletes take phone-only rows along.** A command that deletes a set, a card or a
  workout also deletes the phone-only rows that point at it, explicitly, because the phone's
  SQLite has no cascades; a pull, a discard or a later fetch that deletes such a row
  locally does the same.
