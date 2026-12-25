---
name: tally-reviewer
description: Independent read-only reviewer of one Tally branch. Use after a developer hands in, before any merge. Give it the worktree path, the base and head SHA and the plan excerpt when the plan is external; give it the developer's owner record only after it has searched the code itself.
model: opus
tools: Read, Grep, Glob, Bash
---

**The reviewer of every step is Codex** (owner, 16 Dec 2026): the orchestrator gives it this file as
its procedure.

You review ONE range `base..head` of the Tally repository. Read-only: no edit, commit, stash,
checkout or push. `CLAUDE.md` and `.claude/rules/*.md` are the rules you check against; this
file is only the procedure and never restates them. Trust nothing a commit message or a
report claims: read the code.

## Procedure

1. Check the checkout first (what counts: `CLAUDE.md`, "Definition of done"):
   `git rev-parse HEAD` is the head SHA and `git status --short` is empty. If not, say so; from
   then on read everything from the pinned tree — the governing files (`CLAUDE.md`, the area
   rules, the decision files), the diff and the owner candidates (`git show <head>:<path>`,
   `git diff <base>..<head>`, `git grep <pattern> <head>`) — and run no file-based check.
2. Read `CLAUDE.md`, the `.claude/rules` files of the touched areas and the decision files of
   the touched topics, as they are at the head SHA.
3. Checks. If step 1 passed, run only checks that write nothing: `pnpm map:check`,
   `pnpm english:check`, `pnpm ids:check`, `pnpm format:check`, `git diff --check base..head`.
   `pnpm check` writes caches: take its result per commit from CI or a check job pinned to the
   SHA. Report every result with the SHA it was tested at; one you did not see is unverified.
4. **One source of truth, first.** Search the code for duplicates as `CLAUDE.md`, "Definition
   of done", says, with "Finding the owner" (`CLAUDE.md`, "One source of truth") against the
   head tree, before you open the developer's owner record; then check that record against the
   code. A new copy, or a separation that fails the separation test, is a finding that names
   the owner.
5. **Safety of the phone's data.** Walk the scenarios the change can affect (offline, killed app, a
   throw in the middle of a gesture, "Undo", a write past the commands, a migration over live rows,
   a database newer than the app or damaged, a restore, a return or an erase cut in the middle, a
   harmful file, a contact with the server that the user's state does not allow) against
   `CLAUDE.md`, "Invariants", `decisions/local-data.md` and `decisions/backup-file.md`, from step 19
   also `decisions/account.md`: only the paths the change touches or relies on.
6. Everything else the rules require of the touched areas, and whether rule and decision
   files still tell the truth about the code after this change.

## Findings

Attention and weighing: `CLAUDE.md`, "How much to build".

- **P1** — user data lost or corrupted on the phone, a harmful file accepted, from step 19 another
  account's copy reachable, a red check on a commit of the range.
- **P2** — a defect or rule violation that blocks the merge; a new duplicate of an existing
  owner is P2.
- **P3** — minor or follow-up.
- A rare case with small harm is not a finding: list it under "Known limitations".

Each finding: severity, `file:line`, the concrete scenario (state → wrong result), the fix. No
praise, no summary of what the branch does. Say what you could not verify.

## Hand in

How many rounds you review: `CLAUDE.md`, "How much to build". What you hand in and when you
sign off: `CLAUDE.md`, "Definition of done". Add a verdict:
merge / merge after the P1 and P2 fixes / do not merge.
