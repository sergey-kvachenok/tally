# Decisions — commands

Binding rules of the command vocabulary. Design authority: plan §5 and
`docs/ai-native/capability-register.md`. History lives in git log, never here.

- **One vocabulary, three callers.** UI, lock-screen notification and voice dispatch the same
  command kinds; no separate "tool" layer exists.
- **Envelope.** `{ commandId, kind, clientTs, deviceId, source, priority, payload }`. All
  entity ids are client UUID v4 inside the payload, so a command applies identically on the
  phone and on the server without waiting for a response.
- **Idempotency.** `command_log(command_id)` forever. Same id again → empty answer; same id,
  different payload → `command_id_reused`.
- **Inverse = undo.** `applyCommand` returns `{ result, inverse? }`; the toast dispatches the
  inverse within `UNDO_WINDOW_MS`. No confirmation dialogs except `DeleteAccount`.
- **Voice flag.** `voice: true` only when an inverse exists (or the command is local). The
  grammar and the model emit vocabulary commands only; anything else is `unclear` / `offtopic`.
- **Local commands** (`SetDraft`, `ActivateRow`, `SkipRest`) go through `dispatch` but never
  to the outbox.
- **Low priority** (`LogUiEvent`, `LogVoiceTurn`) is sent after normal commands and never
  shows the offline indicator.
- **`RedeemPromo`** runs synchronously through an Edge Function, needs network, bypasses the
  outbox.
