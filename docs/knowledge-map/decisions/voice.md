# Decisions — voice

Voice comes after the first version (requirements 9), so these decisions are dormant until a
plan step builds it; they are reviewed then.

- **Two parsing paths.** Primary: on the phone, offline — system speech recognition with an
  offline language pack plus our own narrow grammar in ru/en/pl. Fallback: online through
  the `voice_intent` Edge Function and a model, only for phrases the grammar did not
  understand. No network and no match → "Didn't get it. Say it like '100 for 10'".
- **Commands, not content.** Both paths output a vocabulary command or `unclear` /
  `offtopic`; the model's JSON schema is the command Zod schema. Off-topic replies come from
  a fixed on-device phrase list, never from the model.
- **Dry-run first.** A voice command is validated and applied on a copy, then dispatched and
  shown as a filled active row; the toast offers "Undo" when the command has an inverse.
- **Voice flag.** One registry of the vocabulary, built with voice, says what voice may call:
  a command is allowed only when an inverse exists or the command is local. Commands it does
  not allow are never called by voice; `voice_intent` refuses them with `voice_forbidden`.
- **Withheld voice.** Withheld although an inverse exists (the registry does not allow them):
  device-bound, history- or undo-only, spatial, structural and automatic commands, and deleting
  a workout.
- **Server side.** Model key only on the server; per-user daily request limit is a constant;
  the provider sits behind an `IntentModel` interface.
- **Accuracy** of both paths is measured on the grammar fixtures; the grammar is asserted in
  CI, the model run is recorded in `docs/ai-native/eval-prompts.md`.
- **Recognition** (proposed): Android `SpeechRecognizer` via expo-speech-recognition with
  `EXTRA_PREFER_OFFLINE`; a missing offline pack is detected and the user is pointed to system
  settings.
