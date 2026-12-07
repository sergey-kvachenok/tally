# Capability register — every gesture, its command, its voice path

Status: deferred to slice S12 (voice). The hand-kept tables were dropped: they went stale on
every change. In S12 the register is rebuilt, generated from the command vocabulary
(`packages/shared/src/commands/vocabulary.ts`, `COMMAND_SPECS` voice flags), never edited by
hand. Until then the vocabulary itself is the source of truth for every command and its voice
availability; binding rules live in `docs/knowledge-map/decisions/commands.md` and
`decisions/voice.md`.
