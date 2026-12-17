# Capability register — every gesture, its command, its voice path

Status: deferred to slice S12 (voice). The hand-kept tables were dropped: they went stale on
every change. In S12 the register is rebuilt, generated from the command vocabulary
(`packages/shared/src/commands/vocabulary.ts`), never edited by hand. Until then the vocabulary
itself is the source of truth for every command; binding rules live in
`docs/knowledge-map/decisions/commands.md` and
`decisions/voice.md`.
