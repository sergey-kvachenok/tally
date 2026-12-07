# Knowledge Map — index of decisions

Last updated: 2026-12-07

Binding rules and their "why" (CLAUDE.md §3) live in `docs/knowledge-map/decisions/`, one file
per topic. Read the topic's file before changing behaviour in that area; never read them all.
A new, renamed or deleted decision file updates its row below in the same change;
`pnpm map:check` verifies that the table lists exactly the files in that folder.

**Finding reusable code.** There is no table of symbols: search the code. Run `rg` with the
concept and 2–4 synonyms, `packages/shared` first, then the app and the database —
`rg -n "oneRepMax|e1rm|estimatedMax" packages apps supabase` — and read the closest match
before writing anything new (CLAUDE.md §2). `pnpm dup` (jscpd, threshold 0) catches the rest.

## Decision topics (`docs/knowledge-map/decisions/`)

| Topic          | File                | Binding rules                                                                                                                            | Keywords                                                                                           |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Commands       | `commands.md`       | vocabulary envelope, idempotency, inverse = undo, pure appliers, describe, voice flag, card positions, restore and merge of offline work | command, kind, envelope, inverse, undo, applier, describe, voice flag, position, restore, priority |
| Data model     | `data-model.md`     | state-table columns, LWW by client_ts, RLS templates, explicit grants, soft delete, anonymization, placeholder context, SQL appliers     | schema, RLS, grant, client_ts, soft delete, trash, anonymize, catalog, muscles, notes, PGlite      |
| Offline        | `offline.md`        | local SQLite minimum, outbox batches, refusal repair, conflicts, two devices, server dispatcher, refusal mapping, loud sync failures     | outbox, batch, sync, pull, Realtime, conflict, refusal, repair, device, apply_commands             |
| Platform       | `platform.md`       | Expo / EAS / Supabase stack, environments, fingerprint, pnpm layout, TypeScript pin, fonts, dependency policy, native modules, Sentry    | Expo, EAS, fingerprint, OTA, environment, pnpm, TypeScript, font, icon, dependency, Sentry, web    |
| Workout screen | `workout-screen.md` | active row, placeholders until S5, "✓" chain, timed sets, units, menus, RPE, gesture groups, store architecture, telemetry               | workout, active row, placeholder, timed set, unit, menu, RPE, grip, gesture, store, telemetry      |
| Voice          | `voice.md`          | two parsing paths, grammar before model, commands not content, dry-run, what voice may never do, server limits, accuracy                 | voice, grammar, model, voice_intent, dry-run, offtopic, recognition, quota                         |
