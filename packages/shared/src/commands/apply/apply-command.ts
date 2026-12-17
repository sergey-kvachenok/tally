import type { Command } from '../command';
import { APPLIERS } from './appliers';
import type { ApplyResult, Clock } from './apply-result';
import type { ReadModel } from './read-model';

/**
 * The one entry point for a parsed command (parseCommand): the kind's pure applier runs.
 * Never mutates the model.
 */
export const applyCommand = (model: ReadModel, command: Command, clock: Clock): ApplyResult =>
  APPLIERS[command.kind](model, command, clock);
