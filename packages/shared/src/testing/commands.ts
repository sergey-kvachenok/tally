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
import type { COMMAND_KIND } from '../commands/vocabulary';
import { newSet } from '../exercise/set-editor';
import { EMPTY_EXERCISE_SETTINGS } from '../model/exercise';
import { groupPartOf } from '../model/group';
import { fixedClock, TEST_NOW } from './clock';
import { TEST_ID } from './ids';
import { makeExercise } from './rows';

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

type ExerciseForm = PayloadOf<typeof COMMAND_KIND.SaveExercise>;

/** The form of an own exercise nobody set, with one empty set (makeExercise, makeExerciseSet). */
export const makeExerciseForm = (overrides: Partial<ExerciseForm> = {}): ExerciseForm => {
  const exercise = makeExercise();
  const { id, name, type } = exercise;
  const sets = [newSet(TEST_ID.ExerciseSet)];
  return {
    id,
    name,
    type,
    ...groupPartOf(exercise),
    ...EMPTY_EXERCISE_SETTINGS,
    sets,
    ...overrides,
  };
};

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
