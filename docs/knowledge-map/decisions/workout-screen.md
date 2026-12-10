# Decisions — workout

What the workout, its timers, the lock screen and a forgotten workout do: requirements 3.2 and 5. The rules below are what the implementation adds.

- **Every data gesture is one command, or one gesture group** with one toast and one "Undo"
  (`.claude/rules/state-model.md`). Expanding a set, collapsing the stack and open sheets are
  screen state, never commands.
- **Start values are written when the exercise enters the workout** (requirements 3.2): from
  the program, «Прошлый раз» (local sets, `offline.md`) or the library on the phone; «Лучший раз»
  only from the server's answer, so without it the next source is used and the menu choice is
  inactive (requirements 5.5).
- **One current timer, persisted on the phone.** The preparation, a timed set or a rest is one
  phone-only record: phase, exercise and set, end time, mode and the ±15 s already applied. A
  killed app resumes from it when reopened; it is never sent to the server. The rest recorded
  with a set is computed from it when the set is done (requirements 5.3).
- **Signals and the forgotten-workout question are scheduled system notifications**
  (requirements 5.4, 5.8), so they fire with the screen off and the app killed, without the
  server; rescheduled whenever the timer record or the last action changes.
- **The lock-screen card** (requirements 5.7) is the Android persistent notification first;
  the iOS Live Activity comes only after it is checked on a device. Its buttons and the
  notification's buttons call the same commands as the screen (CLAUDE.md, "Invariants").
- **A forgotten workout is never finished by itself**: it pauses and waits for the user
  (requirements 5.8); nothing finishes a workout automatically.
- **Steppers are action-sized** (`TOUCH.actionDp`) like every button of the set editor
  (decision of the author).
