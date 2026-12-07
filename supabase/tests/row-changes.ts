// Envelopes that carry the phone's row changes (apply_row_changes, 0051) for the server
// suites, and a memory model that records the changes of every command it applies.
import {
  COMMAND_KIND,
  type Command,
  type CommandEnvelopeFields,
  type RowChange,
} from '@tally/shared/commands';
import { type MemoryModel, makeCommand } from '@tally/shared/testing';

import { at, serverRefusal } from './command-pair';
import type { SchemaDb } from './harness';

/** The envelope as the phone sends it once it sends what its applier wrote. */
export const withChanges = (command: Command, changes: readonly unknown[]) => ({
  ...command,
  changes,
});

/** A command of step n; the row-change path stores its payload but never reads it. */
export const stepCommand = (n: number, envelope: Partial<CommandEnvelopeFields> = {}): Command =>
  makeCommand(COMMAND_KIND.UpdateSettings, {}, { ...at(n), ...envelope });

/** Sends the changes `build` makes for the command of step n; the refusal, or null. */
export const sendChanges = async (
  db: SchemaDb,
  userId: string,
  n: number,
  build: (command: Command) => readonly unknown[],
  envelope: Partial<CommandEnvelopeFields> = {},
): Promise<string | null> => {
  const command = stepCommand(n, envelope);
  const [result] = (await db.applyCommands(userId, [withChanges(command, build(command))])).results;
  if (result === undefined) throw new Error('a batch of one must answer one result');
  return serverRefusal(result);
};

/** The model, with every applied command's changes recorded by command id. */
export const capturingChanges = (
  model: MemoryModel,
  changes: Map<string, readonly RowChange[]>,
): MemoryModel => ({
  ...model,
  execute: (command, clock) => {
    const result = model.execute(command, clock);
    if (result.ok) changes.set(command.commandId, result.changes);
    return result;
  },
});
