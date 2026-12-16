# Acceptance — one line per criterion, with the date it was last verified

Rows are grouped by topic; each row belongs to a step of the development plan, and what it
checks is the requirements' (`.handoff/prototype-v3/requirements.md`). A step is done when its
rows carry a date or a reason (CLAUDE.md, "Definition of done"). Verified on a dev build on the
phone unless marked otherwise.
The pilot is the whole prototype UI without voice; the lock-screen card's device check is a
separate open point (`docs/knowledge-map/decisions/workout-screen.md`).

Rows kept from earlier steps keep their date where the criterion is a part of what was verified
then; a criterion that changed is pending.

## Repository, environments, CI/CD, rules

| Criterion                                                                                                                                      | Where            | Verified                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------- |
| A PR with a deliberately committed fake key is blocked by gitleaks                                                                             | CI               | 2026-12-16                |
| Merge into `develop` produces an OTA update of "Tally Dev" on next launch                                                                      | CI + phone       | pending (`eas init`)      |
| "Tally" and "Tally Dev" installed side by side, pointing at different Supabase projects                                                        | phone            | pending                   |
| Settings theme (requirements 8): «Мел» light and dark through «Оформление», without restart; the other themes show «· позже» and their message | phone            | pending (settings screen) |
| A new theme is one new token file; the type refuses a missing field                                                                            | code             | 2026-12-06                |
| Every palette passes 4.5:1 text contrast in 4 themes × 2 modes                                                                                 | `pnpm test`      | 2026-12-06                |
| Stepper: a tap on the number opens the keyboard, dot and comma are equal (requirements 4.6)                                                    | phone            | pending (dev build)       |
| Interface strings exist in ru/en/pl through keys                                                                                               | `pnpm typecheck` | 2026-12-06                |
| `pnpm typecheck`, `lint`, `test`, `dup`, `map:check` green                                                                                     | CI               | 2026-12-06 (local)        |

## Server: schema, access, command layer

| Criterion                                                                                                                      | Where       | Verified                          |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------- | --------------------------------- |
| Migrations apply from scratch on a clean Postgres                                                                              | `pnpm test` | 2026-12-06 (PGlite)               |
| User B sees no rows of user A (workouts, exercises, sets); B cannot write as A                                                 | `pnpm test` | 2026-12-06 (PGlite)               |
| Check constraints equal the shared constants                                                                                   | `pnpm test` | 2026-12-06                        |
| Catalog seed: ru/en/pl names and synonyms, one group per exercise, idempotent                                                  | `pnpm test` | pending (one group: data model)   |
| pgTAP green on a local Supabase                                                                                                | CI          | pending (CLI unavailable offline) |
| A batch applies in `clientTs` order; each command is atomic                                                                    | `pnpm test` | 2026-12-06 (PGlite)               |
| Temporary SQLSTATE classes (40, 53, 55P03) fail the batch; `apply_failed` is unlogged and a resend applies                     | `pnpm test` | 2026-12-06 (PGlite)               |
| A `command_id` logged by a concurrent batch answers the replay; the log row is inserted once with its final result             | `pnpm test` | 2026-12-06 (PGlite)               |
| `clientTs` reads like the shared schema; envelopes over `cmd_max_envelope_bytes()` and foreign device ids are refused unlogged | `pnpm test` | 2026-12-06 (PGlite)               |
| Of the command layer only `apply_commands` (and `sync_pull_bound`) is executable by clients                                    | `pnpm test` | 2026-12-06 (PGlite)               |
| A repeated `commandId` changes nothing and answers `duplicate`; another payload is `command_id_reused`                         | `pnpm test` | 2026-12-06 (PGlite)               |
| An older command writes only its own fields and never moves `client_ts` back (sets, workouts, settings)                        | `pnpm test` | 2026-12-06 (PGlite)               |
| Signed-out callers apply nothing; a stranger reads no `command_log` row                                                        | `pnpm test` | 2026-12-06 (PGlite)               |
| The Edge Function forwards the caller's JWT and answers error-shaped JSON on every failure                                     | `pnpm test` | 2026-12-06 (handler)              |
| `apply_commands` deployed to dev; a phone's outbox drains through it                                                           | phone       | pending (mobile sync, deploy)     |
| The scripted queue over every server kind ends in the same rows on the server as in the memory model; a replay changes nothing | `pnpm test` | 2026-12-06 (PGlite)               |
| Two batches of one user never interleave (advisory lock); cards stay at 0..n-1                                                 | `pnpm test` | 2026-12-07 (PGlite)               |

## Phone: dispatch, outbox, sync

| Criterion                                                                                                                                                                             | Where       | Verified                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------- |
| `dispatch` applies on SQLite and the store, enqueues non-local kinds, refusals write nothing                                                                                          | `pnpm test` | 2026-12-06 (node:sqlite)                  |
| The SQLite writer follows `mergeRowChange`: older commands write own fields, clocks never go back                                                                                     | `pnpm test` | 2026-12-06 (node:sqlite)                  |
| Local SQLite migrations apply                                                                                                                                                         | `pnpm test` | 2026-12-06 (node:sqlite)                  |
| Outbox sends normal before low, then by `clientTs`; confirmed leave; a server error keeps the command and the ones after it, retried in order                                         | `pnpm test` | 2026-12-07                                |
| A rule refusal keeps the change and its rows and holds the later changes; «Повторить» resends; «Убрать» restores the account's copies with an Undo                                    | `pnpm test` | pending (later changes wait)              |
| 50 changes offline: all applied locally, 50 unsent; online: the queue drains                                                                                                          | `pnpm test` | pending (unsent count)                    |
| Pull reads each table after its cursor, keyset-paged, strictly before `sync_pull_bound`                                                                                               | `pnpm test` | 2026-12-06 (mocked server)                |
| Pull never overwrites a row a waiting or refused command wrote; a natural-key clash converges to the server's row; unwritten rows are deferred and written later                      | `pnpm test` | 2026-12-06 (node:sqlite)                  |
| Dropped sync failures reach the error sink once; `dispatch` never throws (`local_apply_failed`)                                                                                       | `pnpm test` | 2026-12-06                                |
| Screen open / leave and button taps dispatch `LogUiEvent` at low priority and are never counted as unsent changes                                                                     | `pnpm test` | pending (unsent count)                    |
| "Undo" toast for 5 s after a reversible command; tapping it dispatches the inverse                                                                                                    | phone       | pending (dev build)                       |
| The first launch works without network; the account is created at the first network contact and the queued changes are sent then                                                      | phone       | pending (dev build)                       |
| A lost session stops sending, the changes wait, «Войти снова» is the usual sign-in                                                                                                    | `pnpm test` | pending (account step)                    |
| Every implemented kind has a payload, an applier and a toast in ru/en/pl                                                                                                              | `pnpm test` | 2026-12-06                                |
| Every reversible command: command → inverse → the same domain state                                                                                                                   | `pnpm test` | pending (proved for the earlier commands) |
| Local commands never enter the outbox and their rows survive a restart                                                                                                                | `pnpm test` | 2026-12-06 (node:sqlite)                  |
| Every command and every offered "Undo" fits one envelope (checked in dispatch before the local apply); an "Undo" that does not fit is not offered and is reported                     | `pnpm test` | 2026-12-07 (PGlite, node:sqlite)          |
| The outbox sends at most `OUTBOX_BATCH_SIZE` commands / `OUTBOX_BATCH_BODY_BYTES` per request and halves a batch the server cannot take; text with NUL or a lone surrogate is refused | `pnpm test` | 2026-12-07 (node:sqlite)                  |

## Workout: gestures and performance

| Criterion                                                                                                                                                                                                                                                                                                                                             | Where       | Verified                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------------------------- |
| Search: library + untouched catalog, ru/en/pl names and synonyms; Create „…“                                                                                                                                                                                                                                                                          | `pnpm test` | 2026-12-07 (node:sqlite)    |
| The add-exercise search offers no archived exercise                                                                                                                                                                                                                                                                                                   | `pnpm test` | pending (archive)           |
| An exercise name, own or a renamed catalog one, is refused over the requirements' limit (2.3); the search field stops there                                                                                                                                                                                                                           | `pnpm test` | 2026-12-07 (payload)        |
| "Replace" on a card with done sets keeps that card with only its done sets (they go to history as its own) and adds the new card right after it, one Undo (requirements 5.5)                                                                                                                                                                          | `pnpm test` | pending (criterion changed) |
| Signals: vibration by default, sound instead; they fire with the screen off and the app killed                                                                                                                                                                                                                                                        | phone       | pending (dev build)         |
| Buttons ≥ 56 dp, steppers 56 dp (decision of the author), values readable at arm's length; 200 % font scale does not break rows                                                                                                                                                                                                                       | phone       | pending (dev build)         |
| Force-close mid-workout: the workout and the running timer come back                                                                                                                                                                                                                                                                                  | phone       | pending (dev build)         |
| Hot path (SetDraft, ActivateRow, "✓", EditSet, Reorder, Remove, tap): statements per operation under `MAX_STATEMENTS_PER_OP` at `HOT_PATH_BASE`, the same at every size of `GROWN_SIZES` (more cards, more sets, `HOT_PATH_LARGE`); no history read; a tap runs no statement. Reorder / Remove still write all dense positions until part 2           | `pnpm test` | 2026-12-07 (node:sqlite)    |
| Time (manual, after a step on an idle machine: `pnpm --filter @tally/mobile perf`): medians at `HOT_PATH_LARGE` under `BUDGET_MS`, at most `RATIO` × the same operation at `HOT_PATH_BASE`, same run, `SETS_PER_CARD` sets per card                                                                                                                   | manual      | 2026-12-07 (node:sqlite)    |
| Render counts: SetDraft / LogSet re-render only their rows; clock, stopwatch and toast only their component; drag 0                                                                                                                                                                                                                                   | `pnpm test` | 2026-12-07 (jsdom)          |
| 20 mounts and unmounts leave timers, store subscriptions and listeners at baseline; caches are bounded                                                                                                                                                                                                                                                | `pnpm test` | 2026-12-07 (jsdom)          |
| Leak tests with the toast host, open sheets and swipe rows; Keyboard / AppState / Dimensions / AccessibilityInfo listeners; store subscriptions; rAF under fake timers                                                                                                                                                                                | `pnpm test` | pending                     |
| Render probes in every screen component with counts (not only names; all others 0); render tests of tap telemetry and of a row arriving through `applyTouchedRows` / `projectInto`                                                                                                                                                                    | `pnpm test` | pending                     |
| One reduced-motion value per app; animations stop on unmount; one cached `Intl.Collator` in search                                                                                                                                                                                                                                                    | `pnpm test` | pending                     |
| A gesture that throws rolls back SQLite, store, pending count and toast; a group or an Undo with a refusal or a missing inverse rolls back in one savepoint with an error, no compensating commands in the outbox                                                                                                                                     | `pnpm test` | 2026-12-07 (node:sqlite)    |
| Lint refuses whole-store subscriptions, object-literal selectors, getLocales and new Intl outside i18n                                                                                                                                                                                                                                                | `pnpm lint` | 2026-12-07                  |
| Lint closes the store-read bypasses (identity and block selectors, Object.values / map, destructuring, arrays, named selectors, shallow with new objects), Intl without new, toLocaleString, localeCompare, react/jsx-no-bind and object props on memo list items, Pressable / TouchableOpacity / TextInput outside components/ui; a fixture per rule | `pnpm lint` | pending                     |
| Point updates equal the full projection after every step of random gestures, inverses and undos (fast-check)                                                                                                                                                                                                                                          | `pnpm test` | 2026-12-07 (node:sqlite)    |
| Last time is re-read after Finish, a history edit or a pull                                                                                                                                                                                                                                                                                           | `pnpm test` | 2026-12-07 (node:sqlite)    |
| Telemetry is buffered: a tap notifies no store and opens no transaction; 20 events, 30 s or background write them in one transaction                                                                                                                                                                                                                  | `pnpm test` | 2026-12-07 (node:sqlite)    |

## Library

| Criterion                                                                                                  | Where       | Verified |
| ---------------------------------------------------------------------------------------------------------- | ----------- | -------- |
| A merge from or into an exercise others were merged into redirects those rows (one hop; requirements 4.10) | `pnpm test` | pending  |

## Supersets

| Criterion                                                                                                                                                             | Where       | Verified |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------- |
| AddExercise: replace the `superset_group_not_found` refusal by a check that the group exists in this workout; the inverse of RemoveExercise of a grouped card applies | `pnpm test` | pending  |
