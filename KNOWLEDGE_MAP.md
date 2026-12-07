# Knowledge Map — index of decisions

Last updated: 2026-12-07

Index of the decision files in `docs/knowledge-map/decisions/`. How to use and keep it:
CLAUDE.md §7; reusable code is found by searching the code (CLAUDE.md §1).

## Decision topics (`docs/knowledge-map/decisions/`)

| Topic            | File                  | Binding rules                                                                                                                               | Keywords                                                                                           |
| ---------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Commands         | `commands.md`         | vocabulary envelope, idempotency, inverse = undo, pure appliers, describe, voice flag, card positions, restore and merge of offline work    | command, kind, envelope, inverse, undo, applier, describe, voice flag, position, restore, priority |
| Data model       | `data-model.md`       | state-table columns, LWW by client_ts, RLS templates, explicit grants, soft delete, anonymization, placeholder context, no new SQL appliers | schema, RLS, grant, client_ts, soft delete, trash, anonymize, catalog, muscles, notes, PGlite      |
| Deliberate twins | `deliberate-twins.md` | the only allowed copies of a behaviour or fact, each with owner and reason; twins being removed and the task that deletes them              | twin, mirror, duplicate, owner, parity, equality test, source of truth                             |
| Offline          | `offline.md`          | local SQLite minimum, outbox batches, refusal quarantine, conflicts, two devices, server dispatcher, refusal mapping, loud sync failures    | outbox, batch, sync, pull, Realtime, conflict, refusal, quarantine, device, apply_commands         |
| Platform         | `platform.md`         | Expo / EAS / Supabase stack, environments, fingerprint, pnpm layout, TypeScript pin, fonts, dependency policy, native modules, Sentry       | Expo, EAS, fingerprint, OTA, environment, pnpm, TypeScript, font, icon, dependency, Sentry, web    |
| Workout screen   | `workout-screen.md`   | active row, placeholders until S5, "✓" chain, timed sets, units, menus, RPE, gesture groups, store architecture, telemetry                  | workout, active row, placeholder, timed set, unit, menu, RPE, grip, gesture, store, telemetry      |
| Voice            | `voice.md`            | two parsing paths, grammar before model, commands not content, dry-run, what voice may never do, server limits, accuracy                    | voice, grammar, model, voice_intent, dry-run, offtopic, recognition, quota                         |
