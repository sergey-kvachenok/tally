# Decisions — voice

Voice comes after the first version (requirements 9), so these decisions are dormant until a plan
step builds it; they are reviewed then. Voice belongs to Pro.

- **A short phrase** in the running workout (owner, 25 Dec 2026): the phone turns speech into text,
  and our own narrow grammar in ru/en/pl reads it, offline where the phone has a language pack. A
  model is asked, online, only for a phrase the grammar did not understand. No network and no match
  → "Didn't get it. Say it like '100 for 10'".
- **A dictated workout** (owner, 25 Dec 2026): one recording of up to 3 minutes, one call of the
  model, a draft, «Сохранить». The speech may name the day («3 дня назад»); the model marks the
  words and the phone computes the date (proposed).
- **Commands, not content.** Both ways of reading a phrase output a vocabulary command or `unclear`
  / `offtopic`; the model's JSON schema is the command Zod schema. Off-topic replies come from a
  fixed on-device phrase list, never from the model.
- **Dry-run first.** A voice command is validated and applied on a copy, then dispatched and
  shown as a filled active row; the toast offers "Undo" when the command has an inverse.
- **Voice flag.** One registry of the vocabulary, built with voice, says what voice may call: a
  command is allowed only when an inverse exists. Commands it does not allow are never called by
  voice, and the server refuses to answer with one. Open: which gestures without an inverse voice
  may call (filling a set, «Готово»); decided before voice is built.
- **Withheld voice.** Withheld although an inverse exists (the registry does not allow them):
  device-bound, history- or undo-only, spatial, structural and automatic commands, and deleting
  a workout.
- **Server side.** The model key is only on the server; the provider sits behind an `IntentModel`
  interface.
- **Limits** (owner, 25 Dec 2026) are settings of the server, which also checks them; the phone
  shows its answer: calls of the model for short phrases, 15 in the trial and in Pro 30 a day and
  300 a month; dictated workouts, 3 in the trial and in Pro 3 a day, not carried over, with no
  monthly limit. What is left of them is shown under the button.
- **Accuracy** of both ways is measured on the grammar fixtures; the grammar is asserted in CI, the
  model run is recorded in `docs/ai-native/eval-prompts.md`. Voice is promised to the user only after
  10 real dictations (the plan).
- **Recognition** (proposed): Android `SpeechRecognizer` via expo-speech-recognition with
  `EXTRA_PREFER_OFFLINE`; a missing offline pack is detected and the user is pointed to system
  settings.
