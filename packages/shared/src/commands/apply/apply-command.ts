import type { Command } from '../command';
import type { CommandEnvelope } from '../envelope';
import { narrowCommand } from '../narrow-command';
import { APPLIERS } from './appliers';
import type { Applier, ApplyResult, Clock } from './apply-result';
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
  // The registry pairs each kind with its applier; TypeScript cannot correlate the union.
  const applier = APPLIERS[typed.kind] as unknown as Applier<typeof typed.kind>;
  return applier(model, typed, clock);
};
