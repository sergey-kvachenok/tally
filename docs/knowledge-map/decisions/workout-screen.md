# Workout screen — binding rules (S3.2)

Requirements "Экран тренировки" are the authority; these are the rules the code adds where
they leave a choice open.

- **Every data gesture is one command, or one gesture group.** "Replace" on a card with done
  work = AddExercise right after it + MarkSetsNotDone of its pending rows under one toast
  (`dispatchGroup`: "Undo" runs the inverses newest first). The accordion, sheets, step panel
  and RPE row are screen state, never commands.
- **The active row** is the draft's row while it exists, else the first pending row of the
  first live card. "✓" moves it forward only (next pending row of the card, then of a later
  card). Making a row of another card active marks the pending rows left behind in a card with
  done work as not done (MarkSetsNotDone, no toast); a not-done row is made active by a tap.
- **Placeholders (until S5):** the fact done just before the row in the card; else last time's
  set of the same kind with the same number (a set last time lacked takes its last one; warm-ups
  only from warm-ups); else the plan; else empty. Last time = the most recent finished, not
  deleted workout with the exercise (`getPreviousSets`).
- **"✓"** logs the draft, and the placeholder where the draft is empty. Then the automatic
  warm-up (SetSetType, typeSource auto, no toast) for weight × reps exercises, then the move on
  the card's first work set (ReorderExercise auto, toast names the card), then ActivateRow.
  On a done row the button is "Save" (EditSet of the typed values; the rest is not restarted).
- **Timed sets:** the first "✓" is StartSet (startedAt = now), the second LogSet with the
  stopwatch's seconds. In-app signals at the target, then every
  `user_settings.overtime_signal_sec` (default 10, null = once); off when vibration is off.
  Lock-screen signals are S7.
- **Units:** the card's unit is the exercise's `displayUnit`, else the workout's. The
  workout's kg/lb toggle (EditWorkout) changes cards without an exercise unit; the step panel's
  kg/lb and step chips are UpsertExercise of the whole library row. Stored weight is kg to
  0.01; `inputUnit`/`inputValue` keep what was typed.
- **New cards** ("+ exercise", creating) get three pending rows; a replacing card gets as many
  rows as the old card had left (at least one). New rows have no plan: placeholders come from
  history.
- **Menus.** Card "⋯" / long press: Replace, Skip, Note, Delete. Row long press: Delete. Workout
  "⋯" (S3.2): + exercise, kg/lb, workout note; Finish, Pause and default rest arrive with S3.3 /
  S7 and are not shown before they work.
- **RPE** buttons 1–10 in two rows of five (each ≥ 48 dp); the same value again clears it.
- **Skip has no reason** (decision of the author): the toast is "Skipped · Undo";
  SkipExercise carries the card and skippedAt only (server 0049 dropped the column).
