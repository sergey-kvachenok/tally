# Decisions — voice

- **Two parsing paths.** Primary: on the phone, offline — system speech recognition with an
  offline language pack plus our own narrow grammar in ru/en/pl. Fallback: online through
  the `voice_intent` Edge Function and a model, only for phrases the grammar did not
  understand. No network and no match → "Didn't get it. Say it like '100 for 10'".
- **Commands, not content.** Both paths output a vocabulary command or `unclear` /
  `offtopic`; the model's JSON schema is the command Zod schema. Off-topic replies come from
  a fixed on-device phrase list, never from the model.
- **Dry-run first.** A voice command is validated and applied on a copy, then dispatched and
  shown as a filled active row; the toast offers "Undo".
- **Voice flag.** `voice: true` only when an inverse exists or the command is local
  (`COMMAND_SPECS`).
- **Never by voice:** commands with `voice: false` (no inverse, account, templates, program,
  library, settings, promo). `voice_intent` (planned, S14) refuses them with
  `voice_forbidden`.
- **Partial and withheld voice.** EditWorkout by voice changes `displayUnit` only; EditSuperset
  rounds and rest only; voice never starts a new workout while one runs ("Start new" is screen
  only). Withheld although an inverse exists: ClaimWorkout (device-bound), ReopenWorkout /
  RestoreWorkout / RestoreSet (history or undo path only), DeleteWorkout (requirement),
  ReorderExercise (spatial), Group/UngroupSuperset (structural), MarkSetsNotDone /
  MarkSetsPending (automatic).
- **Server side.** Model key only on the server; per-user daily request limit is a constant;
  the provider sits behind an `IntentModel` interface.
- **Accuracy** of both paths is measured on the grammar fixtures; the grammar is asserted in
  CI, the model run is recorded in `docs/ai-native/eval-prompts.md`.
- **Recognition** (proposed): Android `SpeechRecognizer` via expo-speech-recognition with
  `EXTRA_PREFER_OFFLINE`; a missing offline pack is detected and the user is pointed to system
  settings.
