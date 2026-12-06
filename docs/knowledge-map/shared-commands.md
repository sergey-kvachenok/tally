# shared-commands — `packages/shared/src/commands`

| Symbol                                      | File                         | Purpose                                                                         | Notes                                 |
| ------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- | ------------------------------------- |
| `COMMAND_KIND` / `COMMAND_KINDS`            | `src/commands/vocabulary.ts` | Every command name of plan §5 as a const object + list                          | add a kind here first                 |
| `COMMAND_SPECS` / `CommandSpec`             | `src/commands/vocabulary.ts` | Per-kind flags: voice, local, inverse kind                                      | voice ⇒ inverse or local (tested)     |
| `COMMAND_SOURCE`                            | `src/commands/envelope.ts`   | ui / notification / voice origin of a command                                   | stored in command_log.source          |
| `COMMAND_PRIORITY`                          | `src/commands/envelope.ts`   | normal / low send priority                                                      | low never keeps the offline indicator |
| `commandKindSchema`                         | `src/commands/envelope.ts`   | Zod enum over COMMAND_KINDS                                                     |                                       |
| `commandEnvelopeSchema` / `CommandEnvelope` | `src/commands/envelope.ts`   | Common envelope: commandId, kind, clientTs, deviceId, source, priority, payload | payload narrowed per kind in S2       |
| `REFUSAL_REASON`                            | `src/commands/envelope.ts`   | Server refusal codes: command_id_reused, voice_forbidden                        | grows with apply_commands             |
