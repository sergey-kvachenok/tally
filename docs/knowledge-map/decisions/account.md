# Decisions — account

What the user sees, when each action is offered and every text: requirements 8 «Аккаунт» and the
sheets of requirements 1. The rules below are what the implementation adds. The queue, the
session and the refusal plaque: `offline.md`.

**Sign-in comes last** (owner, 22 Dec 2026): Apple and Google sign-in and everything that needs
it are built after the rest of the app is installed on the owner's phone. Until then the account
stays anonymous, so after an uninstall or on another phone the user cannot get the data back.

Built: on the server, the phone's registration, the record of the open phone at the first
registration and the first settings row of a new account (`register_device`,
`supabase/migrations/0005_write_path.sql`; the row: `data-model.md`, "One write path"); on the
phone, work before the account and the first binding to it ("The account appears with the
network"), the registration before the first send, seeded with the phone's first settings row
as it was created and held, before any call, without it
(`apps/mobile/src/lib/sync/registration.ts`). An answer that the phone is not the open one
holds the queue and erases nothing until the transfer flows of step 20. Target per the
requirements; the code does not have this yet: the request identity below, the `moved` and
`deleted` answers (`apps/mobile/src/lib/sync/outcome-class.ts`), the change of the open phone
at a transfer or a sign-out, and every account action. Until their step lands an agent keeps
the old behaviour working and extends none of it.

- **The account appears with the network.** The app works without an account from the first
  launch; the anonymous account is created at the first contact with the network and the queued
  changes are sent then (requirements 8). A phone with a stored user id never creates another
  account by itself; after an erase (below) it is a new phone and the rule starts again.
  - **Before it** the rows and the waiting commands belong to a provisional owner, an id made
    on the phone (`apps/mobile/src/lib/runtime/create-runtime.ts`). It never leaves the phone:
    not in a request, not in an error report.
  - **The binding** (`apps/mobile/src/lib/sync/account-binding.ts`) takes the account from the
    session the auth client persisted, read back, never from the answer of the sign-up: a phone
    killed between the two finds the same account at its next start. Only an anonymous session
    with a valid user id is taken; any other is held and reported, and nothing is sent, until
    sign-in into an existing account is built (step 20). A pass makes at most one new sign-up,
    and only when the answer was that no session is persisted: a session that could not be read
    is not "none". The auth client goes on with a sign-up after the phone stopped waiting for
    it, so one that has not settled is waited for by the next pass, never repeated.
  - **The provisional owner is replaced once** (`apps/mobile/src/lib/sync/rebind-owner.ts`), in one
    transaction with the storing of the user id: in the rows, in the waiting commands' row changes
    and in the registration's seed, field by field (the owner column of a table is generated:
    `.claude/rules/supabase.md`), never as text. The command ids stay. A phone that already holds a
    row of the account, or a command that cannot be read, is not rewritten: held and reported. What
    works for the owner in the running app is made anew in the same turn, before any request.
  - **Limits.** A sign-up that reached the server but whose session never reached the phone's
    storage leaves an empty anonymous account behind: no device, no settings, no command. A
    persisted anonymous session is taken without a proof that this installation made it.
- **One open phone per account.** The server records which phone the account is open on: the
  phone that created it, then the phone of the sign-in that took it over (transfer); a sign-out
  leaves it open on none. A call from a phone while another phone is recorded is answered
  `moved`, so `moved` always means that another phone took the account (requirements 8,
  «Старый телефон после переноса»); a call while no phone is recorded records the caller.
- **The phone registers itself.** The phone registers its device id with the account through
  `register_device`, the only way a client reaches the registration tables. A registration
  records the phone as the open one when the account has none recorded, and never takes the
  account over from another phone; it answers whether the calling phone is the open one.
- **Every call says which phone calls** (target, step 20b). The phone sends its device id with
  every call to the server; a command envelope carries it (`deviceId`, checked against the
  caller's registered phones by the write path). How reads and account functions carry and
  check it (the outline: a request header and a check before every request; its support on
  hosted Supabase is unverified) is settled in step 4 or 20b. A
  call for a deleted account is answered `deleted`. What these answers and the user's actions erase, and
  that nothing else does: CLAUDE.md, "Invariants".
- **Erasing is local.** What it erases and resets: requirements 8 «Стирание телефона»; the
  phone-only rows and the outbox go with the user rows. When it runs: CLAUDE.md, "Invariants".
- **Account actions are online operations, not commands.** Sign-in (link, sign-in into an
  existing account, transfer), sign-out and account deletion never dispatch, never enter the
  outbox and have no inverse; each waits for the server's answer and settles. No answer or an
  error changes nothing on the phone and says so (requirements 8). A sign-out that reached the
  server but whose answer was lost left no phone recorded, so the phone's next call records it
  again; the user can sign out again, and a sign-out with no phone recorded is answered as done.
- **Unsent changes survive a sign-in.** The outbox is kept through every sign-in, a sign-in into
  an existing account with the phone's own data included, and is then sent under the account the
  sign-in opened; after a lost session a refused change goes with it, as by «Повторить»
  (requirements 8 «Вход», «Вход на телефоне со своими данными», «Вход потерян»).
- **Sign-in links before it merges.** A provider without an account is linked to the current
  account: no row moves. A provider with an account takes the phone's own data into that account
  on the server, as requirements 8 lists it; a body-weight entry of a day both have is decided by
  last write wins (`clientTs`, `data-model.md`); the user row of a catalog exercise both have:
  `data-model.md`, "A catalog exercise is referred to directly"; an own exercise with the same
  name stays a separate row. The phone then loads the account.
- **Transfer moves the open phone.** The new phone loads what reached the server, a running
  workout included (requirements 8). The old phone is never asked; it learns at its next call
  (`moved`).
- **Deletion is confirmed by the server.** The server deletes the account's rows and its
  sign-in, then answers the phone (CLAUDE.md, "Invariants"). In-app deletion
  is required before the first store build (Google Play or TestFlight). Whether a store also asks
  for a deletion link on a website is to check at that step; a deletion made outside the app
  reaches the phone as `deleted`.
- **A lost session is shown, not repaired silently.** «Войти снова» is the usual provider sign-in
  (requirements 8); until then the phone keeps working and its changes wait (`offline.md`).

## What the device showed

Step 4, 22 Dec 2026, a probe build on the Android 16 emulator.

| Question                                             | What was seen                                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A new build over the old one                         | The SQLite rows, the exact-alarm permission and the scheduled alarms were kept                                                                                           |
| A build signed with another key over the old one     | Refused (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`); the old app and its rows were kept                                                                                       |
| Apple and Google sign-in linked to the anonymous one | Not run: it waits for the sign-in step. It needs OAuth clients in Google Cloud and, for Apple, a paid developer account; linking must be enabled in the Supabase project |
