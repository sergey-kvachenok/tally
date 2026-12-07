# Acceptance — one line per criterion, with the date it was last verified

Rows come from the requirements and plan §6 "Приёмка". A slice is done when its rows carry a
date. Verified on a dev build on the phone unless marked "CI".

## S0 — repository, environments, CI/CD, rules

| Criterion                                                                                | Where            | Verified                                      |
| ---------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------- |
| A PR with a deliberately committed fake key is blocked by gitleaks                       | CI               | pending (first PR)                            |
| Merge into `develop` produces an OTA update of "Tally Dev" on next launch                | CI + phone       | pending (`eas init`)                          |
| "Tally" and "Tally Dev" installed side by side, pointing at different Supabase projects  | phone            | pending                                       |
| Switching theme in settings changes colours and fonts of every component without restart | phone            | pending (settings screen S11; provider ready) |
| A new theme is one new token file; the type refuses a missing field                      | code             | 2026-12-06                                    |
| Every palette passes 4.5:1 text contrast in 4 themes × 2 modes                           | `pnpm test`      | 2026-12-06                                    |
| Stepper: long press accelerates, tap on number opens keyboard, dot and comma equal       | phone            | pending (built in S3.2, dev build)            |
| Interface strings exist in ru/en/pl through keys                                         | `pnpm typecheck` | 2026-12-06                                    |
| `pnpm typecheck`, `lint`, `test`, `dup`, `map:check` green                               | CI               | 2026-12-06 (local)                            |

## S1 — schema, RLS, catalog, anonymous sign-in

| Criterion                                                                                      | Where       | Verified                          |
| ---------------------------------------------------------------------------------------------- | ----------- | --------------------------------- |
| Migrations apply from scratch on a clean Postgres                                              | `pnpm test` | 2026-12-06 (PGlite)               |
| User B sees no rows of user A (workouts, exercises, sets); B cannot write as A                 | `pnpm test` | 2026-12-06 (PGlite)               |
| A blocked user reads and writes nothing; unblocking returns everything                         | `pnpm test` | 2026-12-06 (PGlite)               |
| SQL e1RM and volume equal `packages/shared/src/stats` on fixtures                              | `pnpm test` | 2026-12-06                        |
| Check constraints equal the shared constants; `features` equals `FEATURES`                     | `pnpm test` | 2026-12-06                        |
| Catalog seed: 100–150 exercises, ru/en/pl names, one primary muscle, idempotent                | `pnpm test` | 2026-12-06                        |
| Local SQLite migrations apply and mirror every server state table                              | `pnpm test` | 2026-12-06 (node:sqlite)          |
| pgTAP green on a local Supabase                                                                | CI          | pending (CLI unavailable offline) |
| After first launch SQLite holds the catalog and user_id; a higher catalog_version pulls deltas | phone       | pending (sync layer, S2)          |

## S2 — command layer, server side

| Criterion                                                                                                          | Where       | Verified                          |
| ------------------------------------------------------------------------------------------------------------------ | ----------- | --------------------------------- |
| Every implemented kind has a SQL `apply_<kind>`; the SQL kinds equal `IMPLEMENTED_KINDS`                           | `pnpm test` | 2026-12-06 (PGlite)               |
| SQL refuses exactly where the shared applier refuses, with the same code                                           | `pnpm test` | 2026-12-06 (PGlite)               |
| A scripted queue over all 14 kinds ends in the same rows on the server as in the memory model                      | `pnpm test` | 2026-12-06 (PGlite)               |
| A batch applies in `clientTs` order; one refusal does not stop the rest; each command is atomic                    | `pnpm test` | 2026-12-06 (PGlite)               |
| Temporary SQLSTATE classes (40, 53, 55P03) fail the batch; `apply_failed` is unlogged and a resend applies         | `pnpm test` | 2026-12-06 (PGlite)               |
| A `command_id` logged by a concurrent batch answers the replay; the log row is inserted once with its final result | `pnpm test` | 2026-12-06 (PGlite)               |
| `clientTs` reads like the shared schema; envelopes over 16 KB and foreign device ids are refused unlogged          | `pnpm test` | 2026-12-06 (PGlite)               |
| Of the command layer only `apply_commands` (and `sync_pull_bound`) is executable by clients                        | `pnpm test` | 2026-12-06 (PGlite)               |
| A repeated `commandId` changes nothing and answers `duplicate`; another payload is `command_id_reused`             | `pnpm test` | 2026-12-06 (PGlite)               |
| An older command writes only its own fields and never moves `client_ts` back (sets, workouts, settings)            | `pnpm test` | 2026-12-06 (PGlite)               |
| Signed out, blocked or deleted callers apply nothing; a stranger reads no `command_log` row                        | `pnpm test` | 2026-12-06 (PGlite)               |
| The Edge Function forwards the caller's JWT and answers error-shaped JSON on every failure                         | `pnpm test` | 2026-12-06 (handler)              |
| `apply_commands` deployed to dev; a phone's outbox drains through it; Realtime delivers `command_log`              | phone       | pending (mobile sync, deploy)     |
| pgTAP on a local Supabase for every `apply_<kind>`                                                                 | CI          | pending (CLI unavailable offline) |

## S2 — command layer, client (dispatch, outbox, sync, UI events, offline indicator)

| Criterion                                                                                                                                             | Where       | Verified                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------- |
| `dispatch` applies on SQLite and the store, enqueues non-local kinds, refusals write nothing                                                          | `pnpm test` | 2026-12-06 (node:sqlite)      |
| The SQLite writer follows `mergeRowChange`: older commands write own fields, clocks never go back                                                     | `pnpm test` | 2026-12-06 (node:sqlite)      |
| Outbox sends normal before low, then by `clientTs`; confirmed leave, refused are marked and shown once                                                | `pnpm test` | 2026-12-06                    |
| A refusal repairs the rows the phone applied (server copy, or deleted), then shows its toast once                                                     | `pnpm test` | 2026-12-06 (mocked server)    |
| 50 commands offline: all applied locally, outbox 50, indicator on; online: outbox drains, indicator off                                               | `pnpm test` | 2026-12-06 (mocked server)    |
| A Realtime `command_log` insert of another device applies through the same applier; unknown kind pulls                                                | `pnpm test` | 2026-12-06                    |
| Pull replays other devices' `command_log`, then each table after its cursor, keyset-paged, strictly before `sync_pull_bound`                          | `pnpm test` | 2026-12-06 (mocked server)    |
| Pull never overwrites a row a pending command wrote; a natural-key clash converges to the server's row; unwritten rows are deferred and written later | `pnpm test` | 2026-12-06 (node:sqlite)      |
| Dropped sync failures reach the error sink once; `dispatch` never throws (`local_apply_failed`)                                                       | `pnpm test` | 2026-12-06                    |
| Screen open / leave and button taps dispatch `LogUiEvent` at low priority; never show the indicator                                                   | `pnpm test` | 2026-12-06                    |
| "Undo" toast for 5 s after a reversible command; tapping it dispatches the inverse                                                                    | phone       | pending (dev build)           |
| Airplane mode: crossed-out cloud in the header; network back: outbox drains, cloud disappears                                                         | phone       | pending (dev build)           |
| First launch signs in anonymously once; restart keeps the same user id                                                                                | phone       | pending (dev build, Supabase) |
| Two phones: a set logged on one appears on the other via Realtime                                                                                     | phone       | pending (deploy, two devices) |

## S3.1 — commands of the workout feed (no UI)

| Criterion                                                                                                                                                                                                                                                                     | Where       | Verified                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------- |
| AddExercise, RemoveExercise, ReplaceExercise, SkipExercise, UnskipExercise, ReorderExercise, MarkSetsNotDone, MarkSetsPending, SetSetType, SetRpe, EditWorkout, AddNote, EditNote, DeleteNote, UpsertExercise, SetDraft, ActivateRow have payload, applier, toast in ru/en/pl | `pnpm test` | 2026-12-06                       |
| Every reversible S3 command: command → inverse → the same domain state                                                                                                                                                                                                        | `pnpm test` | 2026-12-06                       |
| Every server kind has a SQL `apply_<kind>`; the SQL kinds equal `SERVER_KINDS` (implemented minus local)                                                                                                                                                                      | `pnpm test` | 2026-12-06 (PGlite)              |
| The scripted queue over every server kind ends in the same rows on the server as in the memory model; a replay changes nothing                                                                                                                                                | `pnpm test` | 2026-12-06 (PGlite)              |
| SQL refuses the S3 kinds exactly where the shared appliers refuse (owner, another account, malformed payloads)                                                                                                                                                                | `pnpm test` | 2026-12-06 (PGlite)              |
| The phone mirrors user_exercises and notes; SetDraft / ActivateRow never enter the outbox and the draft survives a restart                                                                                                                                                    | `pnpm test` | 2026-12-06 (node:sqlite)         |
| Voice grammar and ru/en/pl fixtures of the voice-enabled S3 kinds                                                                                                                                                                                                             | —           | pending (grammar arrives in S12) |
| Two phones offline on one workout: every command applies in either delivery order, no set is lost, no phone keeps a row the server lacks                                                                                                                                      | `pnpm test` | 2026-12-07 (PGlite)              |
| A delete made on another phone reaches this one even when its own applier refuses the command (refetch by id)                                                                                                                                                                 | `pnpm test` | 2026-12-07 (node:sqlite)         |
| EditWorkout has no note: the workout note is AddNote / EditNote / DeleteNote without a card; templateId arrives in S6                                                                                                                                                         | `pnpm test` | 2026-12-07                       |
| A set logged or fixed on one phone survives the other phone's remove, replace or delete in either delivery order                                                                                                                                                              | `pnpm test` | 2026-12-07 (PGlite)              |
| The search sheet offers live rows only (`merged_into` null, not archived, not hidden): `selectLiveExercises`                                                                                                                                                                  | `pnpm test` | 2026-12-07 (node:sqlite)         |
| Two batches of one user never interleave (advisory lock); cards stay at 0..n-1                                                                                                                                                                                                | `pnpm test` | 2026-12-07 (PGlite)              |
| A set logged on a phone in a workout the other phone discarded brings it back finished (auto); one active workout in either order                                                                                                                                             | `pnpm test` | 2026-12-07 (PGlite, node:sqlite) |
| "Start new" (StartWorkout `replaces`) closes the old workout if it still runs: no set of either phone lost, the new one is the only active                                                                                                                                    | `pnpm test` | 2026-12-07 (PGlite, node:sqlite) |
| A set done offline is kept when the other phone starts new, deletes it or finishes the workout (LogSet into a finished workout), both orders                                                                                                                                  | `pnpm test` | 2026-12-07 (PGlite)              |
| "Undo" after "Start new" brings the old workout back with the same content; one active workout, also with another phone's set in between                                                                                                                                      | `pnpm test` | 2026-12-07 (PGlite, node:sqlite) |
| Every command and every offered "Undo" fits one envelope (checked in dispatch before the local apply); a large "Start new" shows no "Undo" and is reported                                                                                                                    | `pnpm test` | 2026-12-07 (PGlite, node:sqlite) |
| Finish, edits, claim, "Start new" + undo and reopen of one workout end alike in every delivery order (lifecycle clock)                                                                                                                                                        | `pnpm test` | 2026-12-07 (PGlite)              |
| The outbox sends at most 50 commands / 256 KiB per request and halves a batch the server cannot take; text with NUL or a lone surrogate is refused                                                                                                                            | `pnpm test` | 2026-12-07 (node:sqlite)         |

## S3.2 — workout screen: feed and sets

| Criterion                                                                                                                              | Where       | Verified                           |
| -------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------- |
| A set as last time is logged with one "✓" (placeholders as fact); the active row moves on                                              | `pnpm test` | 2026-12-07 (node:sqlite)           |
| The first ± starts from the placeholder; typed values (dot or comma) go through SetDraft and survive a restart                         | `pnpm test` | 2026-12-07 (node:sqlite)           |
| A set with another weight takes at most 3 taps (± and "✓")                                                                             | phone       | pending (dev build)                |
| Auto warm-up by the three conditions; the manual chip wins; warm-up never moves a card                                                 | `pnpm test` | 2026-12-07                         |
| The first work "✓" lifts the card after the last card with done sets; toast "«Name» moved up · Undo"                                   | `pnpm test` | 2026-12-07 (node:sqlite)           |
| "Replace" on a card with done sets keeps them, marks its pending rows not done, adds the new card after it, one Undo                   | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Leaving a card marks nothing; "Save" on a done row returns to the row that was active                                                  | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Timed set: first "✓" starts the stopwatch, it runs past the target, second "✓" records the time                                        | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Overtime signal interval in user_settings (server, shared, SQLite, UpdateSettings); null = once                                        | `pnpm test` | 2026-12-07 (PGlite)                |
| Search sheet: live library + untouched catalog, ru/en/pl names and synonyms; Create „…“                                                | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Stepper: long press accelerates, tap on the number opens the decimal keyboard, dot and comma equal                                     | phone       | pending (dev build)                |
| Haptics: light on ±, medium on "✓", vibration at the timed set's target and every N s                                                  | phone       | pending (dev build, native module) |
| Swipe left on a card → Skip (tap), on a row → Delete; open button closes after 3 s; drag by ⋮⋮ reorders                                | phone       | pending (dev build)                |
| No confirmation anywhere on the screen; every destructive action has a 5-second Undo                                                   | phone       | pending (dev build)                |
| Buttons ≥ 56 dp, steppers 52 dp, values readable at arm's length; 200 % font scale does not break rows                                 | phone       | pending (dev build)                |
| Force-close mid-workout: the feed and the active-row draft come back                                                                   | phone       | pending (dev build)                |
| The screen in 4 themes × 2 modes (web previews, `pnpm screenshots`): no clipped text, overlaps or unreadable text                      | web         | 2026-12-07                         |
| Offline cloud and the Undo toast restyled (inverse surface, contrast ≥ 4.5:1 tested per palette)                                       | `pnpm test` | 2026-12-07                         |
| Normalized store, point updates: SetDraft / LogSet / EditSet read no history; statements per command do not grow with cards or history | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Time budget at 20 × 5 cards, 1000 workouts of history: SetDraft < 2 ms, "✓" < 5 ms, tap < 1 ms; ×10 history ≤ 1.5× time                | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Render counts: SetDraft / LogSet re-render only their rows; clock, stopwatch, network and toast only their component; drag 0           | `pnpm test` | 2026-12-07 (jsdom)                 |
| 20 mounts and unmounts leave timers, store subscriptions and listeners at baseline; caches are bounded                                 | `pnpm test` | 2026-12-07 (jsdom)                 |
| A refused command in a gesture group rolls the group back and shows an error; Undo stops at the first refusal                          | `pnpm test` | 2026-12-07 (node:sqlite)           |
| Lint refuses whole-store subscriptions, object-literal selectors, getLocales and new Intl outside i18n                                 | `pnpm lint` | 2026-12-07                         |

## S4 — supersets (open items from S3)

| Criterion                                                                                                                                                             | Where       | Verified     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------ |
| AddExercise: replace the `superset_group_not_found` refusal by a check that the group exists in this workout; the inverse of RemoveExercise of a grouped card applies | `pnpm test` | pending (S4) |

## S5 / S6 — programs and templates (open items from S3)

| Criterion                                                                                                                                                                                          | Where       | Verified     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------ |
| EditWorkout accepts `templateId` (the template is the caller's), shared and SQL alike                                                                                                              | `pnpm test` | pending (S6) |
| Template exercises naming a merged library row point at its live row                                                                                                                               | `pnpm test` | pending (S6) |
| Shared mirrors the owner and existence check of template, version and round item (StartWorkout, LogSet `restore`, the undo snapshot); a deleted one is `template_not_found`, not `invalid_payload` | `pnpm test` | pending (S6) |

## S9 — library (open items from S3)

| Criterion                                                                                 | Where       | Verified     |
| ----------------------------------------------------------------------------------------- | ----------- | ------------ |
| Own exercises created by mistake ("Create „…“" has no undo) are cleaned up by the archive | phone       | pending (S9) |
| MergeExercises from or into a row others were merged into redirects those rows (one hop)  | `pnpm test` | pending (S9) |
| UnmergeExercises acts only on `exercise_merges`: the automatic merges of S3 stay merged   | `pnpm test` | pending (S9) |
