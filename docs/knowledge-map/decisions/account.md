# Decisions — account, Pro and cloud copies

What the user sees, when each thing is offered and every text: requirements 8.2 and 8.3. The rules
below are the target of steps 19–23, which live only in "Tally Dev" until all of them are ready
(`platform.md`, "The pilot"). Before step 19 there is no sign-in, no server and no check of a plan,
and no code is written for them.

Still in the code until step 3a: the anonymous account, its binding, the registration of the phone
and the session in SQLite. Nothing of it is extended.

## The server

- **It holds three things:** the account, the right to Pro and opaque copies. It never holds, reads
  or computes workouts, statistics or a setting of the app. What exactly it answers about the right is
  decided before step 19.
- **It is built on Supabase,** in the dev project that exists (owner, 26 Dec 2026); what happens to
  that project before step 19: `platform.md`, "The dev project of Supabase". Nothing of the old server
  is its base.
- **When the app contacts it** (CLAUDE.md, "Invariants"):
  - after a tap, in every state: the actions on the account, the purchase and a restore that
    requirements 8.2 and 8.3 give;
  - by itself on Free: never; the same after Pro ended, and when signed in without Pro
    (proposed);
  - by itself in the trial and in Pro: to check the right and to send copies (requirements 8.3).
- **Nothing on the phone waits for it.** Workouts, statistics and the file work the same whatever it
  answers.
- **A stranger's account neither reads nor writes a copy.** How the server keeps the copies and the
  limits it sets: `backup-file.md`, "Security of the file".

## Sign-in

- **Google or Apple, never anonymous,** and only for copies, a purchase and a restore from a copy
  (requirements 8.3).
- **The session:** `backup-file.md`, "Security of the file". The id of the account is kept beside it,
  never in a row or in the file (proposed).
- **Account actions are online operations, not commands.** They never dispatch and have no inverse;
  each settles. No answer or an error changes nothing on the phone and says so. «Выйти» alone needs
  no network (requirements 8.3).
- **Neither «Выйти» nor «Удалить аккаунт» erases the phone** (CLAUDE.md, "Invariants").
- **Another account never gets the data silently** (step 20). The phone remembers which account its
  data is linked to, apart from the session (proposed). Requirements 8.3 covers an account that has
  a copy; what is asked when it has none is open: decided before step 20.

## The right to Pro

- **The server checks the purchase with the store** and decides on the right to write copies. A
  changed app gets neither a second trial nor a copy written without the right (step 21). Where the
  price, the length of the trial and the dates live: requirements 8.2 «Где задаются числа».
- **The locks are the phone's, asked in one place** (step 22). They hide the analysis of
  requirements 8.2, never the history; a formula never depends on the plan. A changed app can take
  them off: a known limitation.
- **Until step 21** the right is given to a test account. How a purchase is tied to an account, the
  other platform and refunds are decided before step 21.

## Cloud copies

What is kept, when a copy is made and what the user decides: requirements 8.3. The content and its
security: `backup-file.md`.

- **The numbers** (how many copies, how long each is kept): requirements 8.2 «Где задаются числа».
  The server counts a term from the end of the access (proposed).
- **The date and the number of workouts go beside the copy,** because the list and the rule of the
  smaller copy (requirements 8.3) need them and the server never opens a copy.
- **A late or old upload never overwrites a newer copy, and an old phone never writes over a new
  one.** The server records which phone writes and a generation number and checks both when it
  accepts a copy (proposed).
- **The right of a phone to write copies does not move to another phone,** neither with Android's
  backup nor with a transfer. A phone not linked to the copies of the account writes none until the
  user decides (requirements 8.3).
- **What was not sent before the app closed is sent later.** A running workout does not hold a copy
  back.
- **«Начать заново» deletes the old copies only after the new one is accepted;** on a phone with
  nothing of its own, at once.
- **A copy being restored is not evicted,** even when the phone could not report that the restore
  failed. The report of a failure carries the fact and the versions, no data (requirements 8.3 for
  how long the copy then stays).

## Deletion is confirmed by the server

The server deletes the account and all its copies, the ones kept after a failed restore too, then
answers the phone (requirements 8.3). The data of the phone stays. A repeat is safe. What the user
sees when the server deleted and only its answer was lost, so that «Ничего не удалено» of
requirements 8.3 would be untrue, is decided before step 23. Whether a store also asks for a
deletion on a website is checked before step 24.

## What the device showed

Step 4 of the earlier plan, 22 Dec 2026, a probe build on the Android 16 emulator.

| Question                                         | What was seen                                                                                      |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| A new build over the old one                     | The SQLite rows, the exact-alarm permission and the scheduled alarms were kept                     |
| A build signed with another key over the old one | Refused (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`); the old app and its rows were kept                 |
| Apple and Google sign-in on Android              | Not run. It needs OAuth clients in Google Cloud and, for Apple, a paid developer account (step 19) |
