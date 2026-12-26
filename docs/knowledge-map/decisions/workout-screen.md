# Decisions — workout

What the workout, its timers, the lock screen and a forgotten workout do: requirements 3.2 and 5. The rules below are what the implementation adds.

- **Every data gesture is one command, or one gesture group** with one toast and one "Undo"
  (`.claude/rules/state-model.md`). Expanding a set, collapsing the stack and open sheets are
  screen state, never commands.
- **The open exercise and set are not stored.** The user opens an exercise, and «Готово» opens the
  one whose turn comes next (requirements 5.2); it lives in memory for as long as the app does. After
  a start of the app the workout opens at the turn after the set done last (`turnNow` and `nextTurn`
  in `packages/shared/src/workout/turns.ts` say whose turn it is, for both). Which set of an exercise
  that is, and so at which one its card opens, one function says for all of them (`openingSet`, the
  same file): the exercise of the set done last goes on after that set, then with one passed by; any
  other begins at its first set not done. With every set done the exercise done last stays open,
  after a start too (`openingCard`, the same file).
- **What each exercise shows is remembered with it**, in the same memory
  (`apps/mobile/src/features/workout/hooks/workout-ui-store.ts`): the set it stands at, whether its stack
  is spread out, and whether «Шаг веса» shows its choices. An exercise that is left keeps its set, though
  a set done elsewhere would have it open at another one; the turn that comes to an exercise opens the set
  of the turn. «Готово» leaves the set it was for. With every set done and none opened there is nothing to
  stack them under, so they are shown spread. All of it goes when the workout is finished or cancelled; one
  brought back opens as after a start of the app.
- **A workout that ends takes its screen along** (`WorkoutOver`,
  `apps/mobile/src/features/workout/components/workout-over.tsx`): the screen leaves to «Сегодня» once no
  workout runs, and no gesture leads there by itself. «Завершить тренировку» and «Отменить тренировку»
  take the number that is being typed first, as every control does. The sheet of the first counts the sets
  at that tap; nothing changes them under it. The «Отменить» of a cancelled one opens the workout again.
- **A done set that is open is only corrected.** Each change of it is written at once, as of any other;
  «Сохранить» takes the number still being typed and says so. The set to go on with (`readSetToDo`,
  `apps/mobile/src/features/workout/lib/read-workout.ts`) stays the one whose turn it is: «Свернуть» and
  «+ Подход» open that one. With every set done «Свернуть» leaves the done one on top, and «+ Подход»
  opens the new one among the spread sets.
- **A set that is deleted leaves its place to the next one,** and the last one to the one before it, done
  or not (`placeAfterRemoved`, `packages/shared/src/exercise/set-editor.ts`, for the form of an exercise
  too). When it was the last one to do, the exercise is done and shown spread, as after «Готово». Its
  «Отменить» opens it again in its exercise, and leaves the exercise that is open by then.
- **What is done in the open exercise keeps it open** (`useCardGesture`,
  `apps/mobile/src/features/workout/hooks/use-card-gesture.ts`), though the turn goes to another one: only
  «Готово» and the user open another.
- **An «Отменить» takes the number that is being typed first**, as every control does, since it may take
  its page away (`apps/mobile/src/components/toast-host.tsx`). A refused text returns to the number before
  it and its reason is shown; the «Отменить» is done all the same.
- **The running time is counted, never stored.** It is the phone's clock minus the start of the
  workout and, from step 8, minus the pause. One timer moves it, only while «Сегодня» or the
  workout is in front and the app is in the foreground; coming back shows the time that passed.
- **«Готово» takes the number that is still being typed**, and is inactive until the set can be
  done with its numbers (`canBeDone`, `packages/shared/src/workout/card-sets.ts`). A second fast tap
  is not for the next set, which comes under the same finger; nor is one on a weight step for «Готово»,
  which comes there as the choices fold; nor one on «Создать» of the form over the workout for «Готово»
  or an exercise that is there once the form is gone (`useGuardOnReturn`,
  `apps/mobile/src/lib/navigation/use-guard-on-return.ts`); nor one on «Завершить тренировку» for
  the «Завершить» of its sheet, which would end the workout unread; nor one on that «Завершить» for the
  tab that is under it once the workout is gone (the same hook, in the tab bar).
- **The screen scrolls only when the open set changes, or moves as the sets are spread out or stacked,
  and is not wholly visible then**, and at once when the phone asks for less motion; a changed number, or
  the screen being opened, moves nothing.
- **Start values are written when the exercise enters the workout** (requirements 3.2; which source
  comes first is said there): from the program, «Прошлый раз», «Лучший раз» or the library, all read
  on the phone. A source without data is an inactive choice of the menu (requirements 5.5).
- **«Прошлый раз» stands over the spread sets**, in the units and by the step the card has now, under the
  day the workout stands in and not the moment it began (`LastTime`,
  `apps/mobile/src/features/workout/components/last-time.tsx`); a set that was not done is a dash in its
  place. A last time that cannot be read is reported and leaves the line out: the workout goes on.
- **One current timer**, persisted on the phone. The preparation, a timed set or a rest is one
  phone-only record: phase, exercise and set, end time, mode and the adjustments already applied
  (requirements 5.3, 5.7). A killed app resumes from it when reopened; like the running workout it
  is not in the file (`backup-file.md`). The rest recorded with a set is computed from it when the
  set is done; a rest that «Начать подход» ended stays in it, exact, until then (requirements 5.3).
  What deletes a set, a card or a workout takes the timer that points at it along; whether its
  «Отменить» brings the timer back is not in the requirements: it is asked before step 6a.
- **On Android the app's own native code plays the signals** of requirements 5.4, vibration and
  sound, with alarm usage. They are never left to a notification channel, which the system mutes
  ("What the device showed", below). They fire with the screen off and are rescheduled whenever the
  timer record changes. The three short and the long one are one pattern started before the set, not
  four alarms.
- **Exact alarms may be refused.** Android gives them only with a permission that is off by default,
  so a signal must also fire without it: the foreground service of the running workout did. Which of
  the two starts the signal, or both, is settled in step 6a, where the service appears; its card
  comes in step 18. How the forgotten-workout question of 5.8 is delivered is settled in step 8, and
  iOS is not checked.
- **The lock-screen card** (requirements 5.7) is the Android persistent notification first; the iOS
  Live Activity comes with iOS, after it is checked on a device. Its buttons and the notification's
  buttons call the same commands as the screen (CLAUDE.md, "Invariants"). The notification libraries
  checked draw no layout of our own, so the card is a small Expo module of this repository. A button
  that needs no unlock runs the command in a headless JS task; a button with the lock opens the app
  through an activity intent, and the system asks to unlock. A button of an old notification changes
  neither another workout nor restored data (step 18).
- **A forgotten workout is never finished by itself**: it pauses and waits for the user
  (requirements 5.8); nothing finishes a workout automatically.
- **Steppers are action-sized** (`TOUCH.actionDp`) like every button of the set editor
  (decision of the author): the touch zone is that size; the button is drawn as in the prototype.

## What the device showed

Step 4 of the earlier plan, 22 Dec 2026: a probe build (not merged) on the Android 16 emulator. An
emulator cannot show how the vibration feels, a manufacturer's battery saver or a processor that
really sleeps: those wait for the owner's phone (`docs/acceptance.md`, step 17v).

| Question                                                     | What was seen                                                                                                                                 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Exact alarm, screen off, app swiped away                     | Fired at most about 0.2 s late; an inexact alarm was up to 15 s late                                                                          |
| Exact alarm and foreground service in forced deep idle       | Both fired within 10 ms                                                                                                                       |
| Exact alarms not allowed                                     | Scheduling throws; the foreground service still fired on time, after a swipe too                                                              |
| Vibration through a notification channel                     | Unreliable: the system muted most of the signals; the cause was not found                                                                     |
| Vibration and sound played by the app, app killed            | Three short and a long one played to the end                                                                                                  |
| Sound while music plays                                      | The music went on. The music player was the probe's own; a real music app was not tried                                                       |
| «−15 с», «+15 с», «Начать подход» without unlock, app killed | The headless JS task ran and wrote to SQLite in under 0.1 s                                                                                   |
| «Готово»                                                     | Asked for the PIN, then recorded the set; with the PIN cancelled nothing was recorded                                                         |
| A JS service started from the background without a tap       | Refused by Android                                                                                                                            |
| The look of the card                                         | Our layout works inside the system's frame. The card arrives collapsed; what the collapsed row shows is requirements 5.7 (owner, 22 Dec 2026) |
