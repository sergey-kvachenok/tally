import type { ReadModel } from '../apply/read-model';
import type { Command } from '../command';
import type { CommandEnvelope } from '../envelope';
import { narrowCommand } from '../narrow-command';
import { DESCRIBERS } from './describers';
import type { Describer, Description } from './description';

export type { Description } from './description';

/**
 * The toast text of a command ("Undo" toast, toast after a voice command) as an i18n key +
 * params. Call it with the model the command is about to apply to (a deleted set is gone
 * afterwards). An unimplemented kind answers kind_not_implemented; never throws.
 */
export const describeCommand = (
  command: Command | CommandEnvelope,
  model: ReadModel,
): Description => {
  const narrowed = narrowCommand(command);
  if (!narrowed.ok) return narrowed;
  const typed = narrowed.command;
  // The registry pairs each kind with its describer; TypeScript cannot correlate the union.
  const describer = DESCRIBERS[typed.kind] as unknown as Describer<typeof typed.kind>;
  return describer(typed, model);
};
