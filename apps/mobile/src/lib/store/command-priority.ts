import {
  COMMAND_KIND,
  COMMAND_PRIORITY,
  type CommandKind,
  type CommandPriority,
} from '@tally/shared/commands';

/** Telemetry kinds: sent after normal commands, never keep the offline indicator on. */
const LOW_PRIORITY_KINDS: ReadonlySet<CommandKind> = new Set([
  COMMAND_KIND.LogUiEvent,
  COMMAND_KIND.LogVoiceTurn,
]);

export const defaultPriorityOf = (kind: CommandKind): CommandPriority =>
  LOW_PRIORITY_KINDS.has(kind) ? COMMAND_PRIORITY.Low : COMMAND_PRIORITY.Normal;
