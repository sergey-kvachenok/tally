import {
  COMMAND_PRIORITY,
  COMMAND_SPECS,
  type CommandKind,
  type CommandPriority,
} from '@tally/shared/commands';

/** Telemetry kinds (vocabulary flag) go after normal commands, never keep the indicator on. */
export const defaultPriorityOf = (kind: CommandKind): CommandPriority =>
  COMMAND_SPECS[kind].telemetry ? COMMAND_PRIORITY.Low : COMMAND_PRIORITY.Normal;
