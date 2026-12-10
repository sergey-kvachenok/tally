# Decisions — account

What the user sees, when each action is offered and every text: requirements 8 «Аккаунт» and the
sheets of requirements 1. The rules below are what the implementation adds. The queue, the
session and the refusal plaque: `offline.md`.

- **The account appears with the network.** The app works without an account from the first
  launch; the anonymous account is created at the first contact with the network and the queued
  changes are sent then (requirements 8). A phone with a stored user id never creates another
  account by itself; after an erase (below) it is a new phone and the rule starts again.
- **One open phone per account.** The server records which phone the account is open on: the
  phone that created it, then the phone of the sign-in that took it over (transfer); a sign-out
  leaves it open on none. A call from any other phone is answered `moved`; a call for a deleted
  account is answered `deleted`. These two answers say that the phone's data no longer belongs to
  an account on the server, and they are the only server answers that erase the phone.
- **Erasing is local and total.** It deletes every user row of the phone and the outbox
  (unsent changes included), resets the settings to the defaults, closes an open "Undo" and
  leaves the phone as at the first launch (requirements 8 «Стирание телефона»). It runs after a
  confirmed sign-out or deletion and on `moved` or `deleted`. No timer erases anything: without
  an answer from the server nothing is erased.
- **Account actions are online operations, not commands.** Sign-in (link, sign-in into an
  existing account, transfer), sign-out and account deletion never dispatch, never enter the
  outbox and have no inverse; each waits for the server's answer and settles. No answer or an
  error changes nothing on the phone and says so (requirements 8).
- **Sign-in links before it merges.** A provider without an account is linked to the current
  account: no row moves. A provider with an account takes the phone's own data into that account
  on the server, as requirements 8 lists it; a body-weight entry of a day both have is decided by
  last write wins (`clientTs`, `data-model.md`); an own exercise with the same name stays a
  separate row. The phone then loads the account.
- **Transfer moves the open phone.** The new phone loads what reached the server, a running
  workout included (requirements 8). The old phone is never asked; it learns at its next call
  (`moved`).
- **Deletion is confirmed by the server.** The server deletes the account's rows and its
  sign-in; the phone erases only after the answer that the account is deleted. In-app deletion
  is required before the first store build (Google Play or TestFlight). Whether a store also asks
  for a deletion link on a website is to check at that step; a deletion made outside the app
  reaches the phone as `deleted`.
- **A lost session is shown, not repaired silently.** «Войти снова» is the usual provider sign-in
  (requirements 8); until then the phone keeps working and its changes wait (`offline.md`).
