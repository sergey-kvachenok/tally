import {
  type Command,
  type CommandEnvelopeFields,
  type CommandOf,
  type PayloadOf,
  withEnvelope,
} from '../commands/command';
import { applyCommand } from '../commands/apply/apply-command';
import type { ApplyResult, Clock } from '../commands/apply/apply-result';
import type { ReadModel } from '../commands/apply/read-model';
import { COMMAND_SOURCE } from '../commands/envelope';
import type { ImplementedKind } from '../commands/payloads';
import { type SentCommand, toSentCommand } from '../commands/wire';
import { fixedClock, TEST_NOW } from './clock';
import { TEST_ID } from './ids';

/** The envelope every test command gets unless a test overrides a field. */
export const TEST_ENVELOPE: CommandEnvelopeFields = {
  commandId: TEST_ID.Command,
  clientTs: TEST_NOW,
  deviceId: TEST_ID.Device,
  source: COMMAND_SOURCE.Ui,
};

export const makeCommand = <K extends ImplementedKind>(
  kind: K,
  payload: PayloadOf<K>,
  envelope: Partial<CommandEnvelopeFields> = {},
): CommandOf<K> => ({ ...TEST_ENVELOPE, ...envelope, kind, payload }) as CommandOf<K>;

/** The inverse of an applied result as a dispatchable command, or null when there is none. */
export const inverseOf = (
  result: ApplyResult,
  envelope: Partial<CommandEnvelopeFields> = {},
): Command | null =>
  result.ok && result.inverse !== undefined
    ? withEnvelope(result.inverse, { ...TEST_ENVELOPE, ...envelope })
    : null;

/**
 * A command as the phone sends it: with the row changes its shared applier writes on `model`.
 * A refused command has nothing to send, so it stops the test.
 */
export const sentCommandOf = (
  model: ReadModel,
  command: Command,
  clock: Clock = fixedClock(),
): SentCommand => {
  const result = applyCommand(model, command, clock);
  if (!result.ok) throw new Error(`${command.kind} was refused: ${result.refusal}`);
  return toSentCommand(command, result.changes);
};
