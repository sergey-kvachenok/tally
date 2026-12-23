import type { Command } from '../command';
import type { ImplementedKind } from '../payloads';
import { APPLIERS } from './appliers';
import type { Applier, ApplyResult, Clock } from './apply-result';
import type { ReadModel } from './read-model';

/**
 * The one entry point for a parsed command (parseCommand): the kind's pure applier runs.
 * Never mutates the model.
 */
export const applyCommand = (model: ReadModel, command: Command, clock: Clock): ApplyResult =>
  // The registry pairs each kind with its applier; TypeScript cannot follow the pair through a key.
  (APPLIERS[command.kind] as Applier<ImplementedKind>)(model, command, clock);
