# Knowledge Map — index of decisions

Last updated: 2026-12-07

Index of the decision files in `docs/knowledge-map/decisions/`: topic, link and search terms
only. How to use and keep it: CLAUDE.md, "Docs and the knowledge map".

## Decision topics (`docs/knowledge-map/decisions/`)

| Topic            | File                  | Binding rules                                                                                                                             | Keywords                                                                                        |
| ---------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Commands         | `commands.md`         | command envelope, idempotency, undo inverses, appliers, describe, card positions, offline merge of a second device                        | command, kind, envelope, inverse, undo, applier, describe, position, restore, priority          |
| Data model       | `data-model.md`       | state-table columns, last write wins, read policies, write path, references, grants, soft delete, anonymization, placeholders, statistics | schema, RLS, policy, grant, client_ts, soft delete, trash, anonymize, catalog, muscles, notes   |
| Deliberate twins | `deliberate-twins.md` | copies that exist across runtimes, their proof and removal                                                                                | twin, mirror, duplicate, owner, parity, equality test, source of truth                          |
| Offline          | `offline.md`          | local storage, outbox batches, quarantine, system writers, session, timeouts, two devices, dispatcher, row changes, refusals              | outbox, batch, sync, pull, Realtime, conflict, refusal, quarantine, device, apply_commands      |
| Platform         | `platform.md`         | stack, environments, fingerprint, pnpm layout, TypeScript pin, fonts, dependencies, native modules, Sentry, web preview                   | Expo, EAS, fingerprint, OTA, environment, pnpm, TypeScript, font, icon, dependency, Sentry, web |
| Workout screen   | `workout-screen.md`   | active row, placeholders, the "✓" chain, timed sets, units, menus, RPE, gesture groups, store, telemetry                                  | workout, active row, placeholder, timed set, unit, menu, RPE, grip, gesture, store, telemetry   |
| Voice            | `voice.md`            | parsing paths, voice flag, dry-run, withheld commands, server limits, accuracy                                                            | voice, grammar, model, voice_intent, dry-run, offtopic, recognition, quota                      |
