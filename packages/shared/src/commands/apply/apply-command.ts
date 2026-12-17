import type { Command } from '../command';
import type { CommandEnvelope } from '../envelope';
import { narrowCommand } from '../narrow-command';
import { APPLIERS } from './appliers';
import type { ApplyResult, Clock } from './apply-result';
import type { ReadModel } from './read-model';

/**
 * The one entry point: an unimplemented kind is refused with kind_not_implemented, a
 * malformed command with invalid_payload; otherwise the kind's pure applier runs. Never
 * throws, never mutates the model.
 */
export const applyCommand = (
  model: ReadModel,
  command: Command | CommandEnvelope,
  clock: Clock,
): ApplyResult => {
  const narrowed = narrowCommand(command);
  if (!narrowed.ok) return narrowed;
  const typed = narrowed.command;
  return APPLIERS[typed.kind](model, typed, clock);
};
