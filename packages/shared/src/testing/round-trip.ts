import type { ApplyResult } from '../commands/apply/apply-result';
import type { Command } from '../commands/command';
import { inverseOf } from './commands';
import type { DomainState } from './domain-state';
import type { MemoryModel } from './memory-model';

type RoundTrip = {
  readonly before: DomainState;
  readonly result: ApplyResult;
  readonly undoResult: ApplyResult | null;
  readonly after: DomainState;
};

/**
 * Executes a command, then its inverse, and returns the domain state before and after: equal when the
 * undo restores the state.
 */
export const roundTrip = (model: MemoryModel, command: Command): RoundTrip => {
  const before = model.domainState();
  const result = model.execute(command);
  const undo = inverseOf(result);
  const undoResult = undo === null ? null : model.execute(undo);
  return { before, result, undoResult, after: model.domainState() };
};
