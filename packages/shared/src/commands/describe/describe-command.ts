import type { ReadModel } from '../apply/read-model';
import type { Command } from '../command';
import type { ImplementedKind } from '../payloads';
import { DESCRIBERS } from './describers';
import type { Describer, Description } from './description';

export type { Description } from './description';

/**
 * The toast text of a parsed command ("Undo" toast, toast after a voice command) as an i18n
 * key + params. Call it with the model the command is about to apply to (a deleted set is gone
 * afterwards). Null for a kind without an «Отменить»: its screen says what happened.
 */
export const describeCommand = (command: Command, model: ReadModel): Description | null =>
  (DESCRIBERS[command.kind] as Describer<ImplementedKind> | undefined)?.(command, model) ?? null;
