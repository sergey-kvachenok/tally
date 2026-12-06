import {
  type Command,
  type CommandEnvelopeFields,
  type CommandOf,
  type PayloadOf,
  withEnvelope,
} from '../commands/command';
import type { ApplyResult } from '../commands/apply/apply-result';
import { COMMAND_PRIORITY, COMMAND_SOURCE } from '../commands/envelope';
import type { ImplementedKind } from '../commands/payloads';
import { TEST_NOW } from './clock';
import { TEST_ID } from './ids';

/** The envelope every test command gets unless a test overrides a field. */
export const TEST_ENVELOPE: CommandEnvelopeFields = {
  commandId: TEST_ID.Command,
  clientTs: TEST_NOW,
  deviceId: TEST_ID.Device,
  source: COMMAND_SOURCE.Ui,
  priority: COMMAND_PRIORITY.Normal,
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
