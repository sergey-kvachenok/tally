// The command vocabulary. A command is the only way to change data: from the UI, a
// notification or voice. This file holds names and flags only; payload schemas, appliers,
// inverses and describeCommand come with the step that implements each command.
//
// voice: the command may be produced by the voice grammar / model (it has an inverse).
// inverse: the kind the 5-second "Undo" toast dispatches; null = not reversible.
// telemetry: carries no user data (sent at low priority; a refusal drops it, never quarantines).

export const COMMAND_KIND = {
  UpdateSettings: 'UpdateSettings',
  LogUiEvent: 'LogUiEvent',
} as const;
export type CommandKind = (typeof COMMAND_KIND)[keyof typeof COMMAND_KIND];
export const COMMAND_KINDS = Object.values(COMMAND_KIND) as readonly CommandKind[];

export type CommandSpec = {
  readonly voice: boolean;
  readonly inverse: CommandKind | null;
  readonly telemetry: boolean;
};

const K = COMMAND_KIND;
const spec = (voice: boolean, inverse: CommandKind | null, telemetry = false): CommandSpec => ({
  voice,
  inverse,
  telemetry,
});

export const COMMAND_SPECS: Readonly<Record<CommandKind, CommandSpec>> = {
  [K.UpdateSettings]: spec(false, K.UpdateSettings),
  [K.LogUiEvent]: spec(false, null, true),
};

/** Whether an outbox row's kind is telemetry (no user data); an unknown kind is not. */
export const isTelemetryKind = (kind: string): boolean =>
  (COMMAND_KINDS as readonly string[]).includes(kind) &&
  COMMAND_SPECS[kind as CommandKind].telemetry;
