# Capability register — every gesture, its command, its voice path

Status: living register, updated in the same change as any gesture or command
(`.claude/rules/commands.md`). Binding decisions: `docs/knowledge-map/decisions/commands.md`,
`decisions/voice.md`. Source of truth for names: `packages/shared/src/commands/vocabulary.ts`.

## Vocabulary

| Term            | Meaning                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **gesture**     | the manual path: a button, swipe, long press, menu item or notification action                                                 |
| **command**     | the vocabulary kind the gesture dispatches; one gesture = one command                                                          |
| **idempotency** | `commandId` (client UUID) + `command_log`; a replay answers its stored result, `duplicate: true`                               |
| **voice**       | `yes` = the grammar and the model may emit it (an inverse exists); `no (reason)` = withheld by the vocabulary (`voice: false`) |
| **undo**        | the inverse kind the 5-second toast dispatches; `—` = not reversible                                                           |

## Ground rules

One gesture = one command = one toast text (`describeCommand`). Voice is never a second
vocabulary. A gesture that is not in this table is a defect. `OPEN` = planned by the slice
named, not built.

`S3.1` = the command contract of the workout feed (payload, applier, inverse, toast, SQL
`apply_<kind>`, convergence and refusal parity) is built in S3.1; the gesture arrives with the
S3 screen. `S2 · Sx` = the command contract (payload schema, pure applier, inverse, `describeCommand`
toast, tests) is built in S2; the gesture arrives with slice Sx. Voice `yes` rows get their
grammar templates and ru/en/pl fixtures in S12.

## Table 1 — gestures and their commands

| #   | Gesture                                                               | Command                                                                   | Undo                                      | Voice              | Slice              |
| --- | --------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------- | ------------------ | ------------------ |
| 1   | Start (template, program position, repeat last)                       | `StartWorkout`                                                            | `DiscardWorkout`                          | yes                | S2 · S3            |
| 2   | "Start new" (ends the running workout)                                | `StartWorkout` (`replaces`)                                               | `DiscardWorkout` (`replaced`)             | no (screen only)   | S2 · S3            |
| 3   | "In progress on another device · Continue here"                       | `ClaimWorkout`                                                            | `ClaimWorkout`                            | no (device-bound)  | S2                 |
| 4   | Finish, auto-close                                                    | `FinishWorkout`                                                           | `ReopenWorkout`                           | yes                | S2 · S3            |
| 5   | History → reopen                                                      | `ReopenWorkout`                                                           | `FinishWorkout`                           | no (history only)  | S2 · S3            |
| 6   | History edit, kg/lb toggle                                            | `EditWorkout`                                                             | `EditWorkout`                             | yes (unit only)    | S3.1 · S3.2        |
| 7   | Delete workout (30-day trash)                                         | `DeleteWorkout`                                                           | `RestoreWorkout`                          | no (requirement)   | S3                 |
| 8   | Restore from trash                                                    | `RestoreWorkout`                                                          | `DeleteWorkout`                           | no                 | S3                 |
| 9   | "✓ Set", notification action, "100 for 10"                            | `LogSet`                                                                  | `UnlogSet`                                | yes                | S2 · S3.2          |
| 10  | "undo" after a set                                                    | `UnlogSet`                                                                | `LogSet`                                  | yes                | S2 · S3.2          |
| 11  | Fix a set; history; "same but eight"                                  | `EditSet`                                                                 | `EditSet`                                 | yes                | S2 · S3.2          |
| 12  | Voice-filled active row; "plus two and a half"                        | `SetDraft` (local)                                                        | —                                         | yes                | S3.1 · S3.2        |
| 13  | "+ set"                                                               | `AddSet`                                                                  | `DeleteSet`                               | yes                | S2 · S3.2          |
| 14  | Remove set                                                            | `DeleteSet`                                                               | `RestoreSet`                              | yes                | S2 · S3.2          |
| 15  | Restore set (undo path)                                               | `RestoreSet`                                                              | `DeleteSet`                               | no                 | S2 · S3.2          |
| 16  | Mark warm-up manually; "warm-up"                                      | `SetSetType`                                                              | `SetSetType`                              | yes                | S3.1 · S3.2        |
| 17  | RPE                                                                   | `SetRpe`                                                                  | `SetRpe`                                  | yes                | S3.1 · S3.2        |
| 18  | Rows left behind become not done (Finish S3.3, Replace)               | `MarkSetsNotDone`                                                         | `MarkSetsPending`                         | no (automatic)     | S3.1 · S3.2 · S3.3 |
| 19  | Active row; "next"                                                    | `ActivateRow` (local)                                                     | —                                         | yes                | S3.1 · S3.2        |
| 20  | "+" in the feed; "add bench press"                                    | `AddExercise`                                                             | `RemoveExercise`                          | yes                | S3.1 · S3.2        |
| 21  | "⋯" → Remove                                                          | `RemoveExercise`                                                          | `AddExercise`                             | yes                | S3.1 · S3.2        |
| 22  | Replace exercise                                                      | `ReplaceExercise`                                                         | `ReplaceExercise`                         | yes                | S3.1 · S3.2        |
| 23  | Skip; "skip"                                                          | `SkipExercise`                                                            | `UnskipExercise`                          | yes                | S3.1 · S3.2        |
| 24  | "Bring back"                                                          | `UnskipExercise`                                                          | `SkipExercise`                            | yes                | S3.1 · S3.2        |
| 25  | Drag handle, auto-reorder                                             | `ReorderExercise`                                                         | `ReorderExercise`                         | no (spatial)       | S3.1 · S3.2        |
| 26  | Group superset / circuit                                              | `GroupSuperset`                                                           | `UngroupSuperset`                         | no (structural)    | S4                 |
| 27  | Ungroup                                                               | `UngroupSuperset`                                                         | `GroupSuperset`                           | no                 | S4                 |
| 28  | Rounds, rest inside a group                                           | `EditSuperset`                                                            | `EditSuperset`                            | yes (rounds, rest) | S4                 |
| 29  | Rest at three levels; "±15 s"; "rest two minutes"                     | `SetRest`                                                                 | `SetRest`                                 | yes                | S7                 |
| 30  | Timer bar → Skip                                                      | `SkipRest` (local)                                                        | —                                         | yes                | S7                 |
| 31  | Pause / resume                                                        | `PauseWorkout` / `ResumeWorkout`                                          | each other                                | yes                | S7                 |
| 32  | Notes; "note …"                                                       | `AddNote` / `EditNote` / `DeleteNote`                                     | each other                                | yes                | S3.1 · S3.2        |
| 33  | Save template                                                         | `SaveTemplate`                                                            | previous version                          | no (editing flow)  | S6                 |
| 34  | Duplicate / delete / restore template                                 | `DuplicateTemplate` / `DeleteTemplate` / `RestoreTemplate`                | each other                                | no                 | S6                 |
| 35  | Save / activate / deactivate program                                  | `SaveProgram` / `ActivateProgram` / `DeactivateProgram`                   | each other                                | no                 | S8                 |
| 36  | "Skip" on Today                                                       | `SkipProgramPosition`                                                     | `UnskipProgramPosition`                   | no                 | S8                 |
| 37  | Create „…“ from search, step chip, kg/lb; library                     | `UpsertExercise`                                                          | `UpsertExercise`                          | no                 | S3.1 · S3.2 · S9   |
| 38  | Hide / archive / restore exercise                                     | `HideExercise` / `UnhideExercise` / `ArchiveExercise` / `RestoreExercise` | each other                                | no                 | S9                 |
| 39  | Merge duplicates                                                      | `MergeExercises`                                                          | `UnmergeExercises`                        | no                 | S9                 |
| 40  | Body weight; "weight eighty-two point five"                           | `LogBodyWeight`                                                           | `DeleteBodyWeight`                        | yes                | S10                |
| 41  | Settings, link reminder, overtime signal interval                     | `UpdateSettings`                                                          | `UpdateSettings`                          | no                 | S2 · S11           |
| 42  | Delete account (two taps, the only confirm)                           | `DeleteAccount`                                                           | — (restore by signing in within 30 days)  | no (requirement)   | S11                |
| 43  | Screen open / leave, tap                                              | `LogUiEvent` (priority low)                                               | —                                         | no (telemetry)     | S2                 |
| 44  | Voice turn record                                                     | `LogVoiceTurn` (priority low)                                             | —                                         | no (telemetry)     | S13                |
| 45  | Promo code in settings                                                | `RedeemPromo` (sync, Edge Function)                                       | — (admin revokes)                         | no                 | S10a               |
| 46  | Rest bar → "Start set"                                                | `StartSet`                                                                | `StartSet` (previous start, usually none) | yes                | S2 · S7            |
| 47  | Lock-screen notification action "Start set"                           | `StartSet` (source notification)                                          | `StartSet`                                | yes                | S2 · S7            |
| 48  | Automatic warm-up after "✓" (three conditions)                        | `SetSetType` (typeSource auto)                                            | — (no toast; the manual chip overrides)   | no (automatic)     | S3.2               |
| 49  | First "✓" of a timed set (stopwatch)                                  | `StartSet`                                                                | `StartSet`                                | yes                | S2 · S3.2          |
| 50  | "Replace" on a card with done sets (one gesture, atomic on the phone) | `AddExercise` + `MarkSetsNotDone` (dispatchGroup)                         | `MarkSetsPending` + `RemoveExercise`      | no (two commands)  | S3.2               |

S3.2 wires the workout screen (rows marked S3.2): every gesture there is one command or, for
row 50, one gesture group under one toast (`dispatchGroup`); moving the active row to another
card marks the pending rows left behind as not done (row 18, no toast). The accordion,
sheets, step panel and RPE row are screen state. Row 41 includes `overtimeSignalSec`
(user_settings; no settings screen yet, the screen reads it with its default of 10 s).

Row 43 is wired in S2: screen open / leave from the root layout's route, a tap from every
`PrimaryButton` (element = its testID). The offline indicator (crossed-out cloud in the tab
header) is state, not a gesture: it shows while the phone is offline or normal-priority
commands wait in the outbox, and dispatches nothing. The "Try again" of the failure screens
("Something went wrong" after a render error, "Could not start" after a failed runtime start)
is screen state too: it re-renders the route or starts the runtime again, writes nothing and
dispatches no command; its tap is logged like every `PrimaryButton`.

Row 6: the workout note is a notes row, so "note …" goes through row 32 (`AddNote` with no
card); `EditWorkout` carries startedAt, finishedAt and displayUnit. Row 37 in S3.1: creating
an own exercise ("Create „…“") has no undo (not destructive; the card's undo removes the
card; mistakes go to the archive in S9); an edit's undo restores the previous fields. Row
22: a new card takes the old card's place; in a running workout a card with done sets is
not replaced (the screen adds a card after it and marks its pending sets not done under one
toast, S3.2); in history the old card's sets move to the new card. Rows 2 and 9: a set
logged on another phone in a workout this phone discarded ("Start new") brings that workout
back into history, finished automatically; the new workout stays active (LogSet carries the
workout's start fields in `restore`); a set done offline in a workout finished meanwhile is
kept. Row 2 is one StartWorkout with `replaces`: the old workout is finished automatically
(done sets) or deleted; "Undo" brings it back (DiscardWorkout `replaced`: reopen, or a compact
snapshot); an undo too large for one envelope is not offered. Voice `yes` rows of S3 get their grammar
in S12 (no grammar exists yet).

## Table 2 — deliberately withheld from voice

Every `no` above is withheld at the vocabulary level (`voice: false`). The short reasons:
no inverse (cannot be undone by a toast), structural or spatial edits (need the screen),
account and entitlement actions (safety), telemetry (not a user intent).

## How to update

Add / change / remove a gesture → the matching row here, in the same change
(`.claude/rules/commands.md`).
