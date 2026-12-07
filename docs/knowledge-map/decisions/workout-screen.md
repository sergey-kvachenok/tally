# Workout screen — binding rules (S3.2)

Requirements "Workout screen" are the authority; these are the rules the code adds where
they leave a choice open.

- **Every data gesture is one command, or one gesture group.** "Replace" on a card with done
  work = AddExercise right after it + MarkSetsNotDone of its pending rows under one toast
  (`dispatchGroup`: "Undo" runs the inverses newest first). The accordion, sheets, step panel
  and RPE row are screen state, never commands.
- **The active row** is the draft's row while it exists, else the first pending row of the
  first live card. "✓" moves it forward only (next pending row of the card, then of a later
  card). Leaving a card marks nothing: rows become "not done" only at "Finish" (S3.3) and at
  "Replace" of a card with done sets. Tapping the active row again changes nothing. Editing a
  done row of any card and pressing "Save" returns to the row that was active before, or to
  the first pending row.
- **Placeholders (until S5):** the fact done just before the row in the card; else last time's
  set of the same kind with the same number (a set last time lacked takes its last one; warm-ups
  only from warm-ups); else the plan; else empty. Last time = the most recent finished, not
  deleted workout with the exercise (`getPreviousSets`).
- **"✓"** is disabled while the row has neither a typed value nor a placeholder; invalid
  input is refused, never clamped. It logs the draft, and the placeholder where the draft is empty. Then the automatic
  warm-up (SetSetType, typeSource auto, no toast) for weight × reps exercises, then the move on
  the card's first work set (ReorderExercise auto, toast names the card), then ActivateRow.
  On a done row the button is "Save" (EditSet of the typed values; the rest is not restarted).
- **Timed sets:** the first "✓" is StartSet (startedAt = now), the second LogSet with the
  stopwatch's seconds. In-app signals at the target, then every
  `user_settings.overtime_signal_sec` (null = once; its default is a settings default,
  `deliberate-twins.md`); off when vibration is off.
  Lock-screen signals are S7.
- **Units:** the exercise's own `displayUnit` beats the workout toggle; otherwise the workout's. The
  workout's kg/lb toggle (EditWorkout) changes cards without an exercise unit; the step panel's
  kg/lb and step chips are UpsertExercise of the whole library row. Stored weight is kg to
  0.01; `inputUnit`/`inputValue` keep what was typed.
- **New cards** ("+ exercise", creating) get three pending rows. "Replace" takes its path by
  any done set, warm-up included: none → ReplaceExercise in place; some → the new card right
  after it with as many rows as were pending (at least one), and only those rows become not done. New rows have no plan: placeholders come from
  history.
- **Menus.** Card "⋯" / long press: Replace, Skip, Note, Delete. Row long press: Delete. Workout
  "⋯" (S3.2): + exercise, kg/lb, workout note; Finish, Pause and default rest arrive with S3.3 /
  S7 and are not shown before they work.
- **RPE** is named "RPE" on the chip and the row label. Buttons 1–10 in two rows of five (each ≥ 48 dp); the same value again clears it.
- **Skip has no reason** (decision of the author): the toast is "Skipped · Undo";
  SkipExercise carries the card and skippedAt only (server 0049 dropped the column).
- **Grip.** Cards are dragged by an explicit six-dot grip, never by the whole card; done time
  is not shown on a row; the active number has no caption under it.
- **A gesture is atomic on the phone, with one toast.** A gesture (`GestureRunner`) is one
  SQLite transaction and one store notification; a throw rolls it back and restores the store
  and the toast. The toasts its commands post merge into one: the last message and an Undo of
  every inverse, newest first (the first "✓" and its lift: "«Name» moved up · Undo" takes back
  both). `dispatchGroup` and Undo run in one savepoint: a refusal, or a command without an
  inverse that fits an envelope, rolls everything back and shows an error; the outbox never
  holds compensating pairs. The server applies the outbox command by command, so a group can
  land partly; commands are ordered so any prefix is valid (AddExercise before
  MarkSetsNotDone: a new card without the marks is still a correct workout).
- **Store architecture.** The store is normalized: workout, cards / sets / notes by id, ordered
  id lists, draft, settings, and per card exercise its live row, name, aliases (the ids merged
  into it) and last time's sets. dispatch patches the rows it touched (`applyTouchedRows`,
  one statement per table, cards before sets); a full projection runs when a workout opens,
  after a repair and after every sync write (with history; point updates for sync are part
  2). Components subscribe to their own slice (cards and rows take an id) with equality.
  Holding ± keeps the number in component state and writes one SetDraft on release. Last
  time's sets of every card exercise come from one statement, by the live id and every id
  merged into it, and are re-read when history, an alias or the active workout changes.
- **Telemetry** is buffered in memory and written in one transaction (20 events, 30 s, or the
  app going to the background); a tap touches no store and opens no transaction.
- **React Compiler is not enabled:** `babel-plugin-react-compiler` is not a dependency of the
  Expo template here and adding it is a build change of its own. Memo, stable callbacks and
  per-id selectors are written by hand and held by render tests.
- **Removing a payload field (0049).** Strict payload keys refuse a `skipReason` still waiting
  in an old outbox; the author accepted it for S3.2 (one tester, no released build). From
  now on a field is removed expand → contract (`.claude/rules/commands.md`).
- **Steppers are action-sized** (`TOUCH.actionDp`) like every button of the panel (decision of the author).
- **An own exercise's name is at most `OWN_EXERCISE_NAME_MAX_LENGTH`** (UpsertExercise
  payload, SQL check 0050 `not valid`: rows stored before keep `EXERCISE_NAME_MAX_LENGTH`); the
  search field stops at the same limit.
