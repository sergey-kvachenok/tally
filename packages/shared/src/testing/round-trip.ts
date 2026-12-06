import type { ApplyResult, Clock } from '../commands/apply/apply-result';
import type { Command } from '../commands/command';
import { isoAfter } from './clock';
import { inverseOf } from './commands';
import type { DomainState } from './domain-state';
import { testUuid } from './ids';
import type { MemoryModel } from './memory-model';

/** The undo runs this long after the command, inside the 5-second window. */
const UNDO_DELAY_SEC = 3;
const UNDO_COMMAND_NO = 0xfff;

export type RoundTrip = {
  readonly before: DomainState;
  readonly result: ApplyResult;
  readonly undoResult: ApplyResult | null;
  readonly after: DomainState;
};

/**
 * Executes a command, then its inverse with a fresh commandId and a later clientTs, and
 * returns the domain state before and after: equal when the undo restores the state.
 */
export const roundTrip = (model: MemoryModel, command: Command, clock: Clock): RoundTrip => {
  const before = model.domainState();
  const result = model.execute(command, clock);
  const undo = inverseOf(result, {
    commandId: testUuid(UNDO_COMMAND_NO),
    clientTs: isoAfter(command.clientTs, UNDO_DELAY_SEC),
  });
  const undoResult = undo === null ? null : model.execute(undo, clock);
  return { before, result, undoResult, after: model.domainState() };
};
