import { type Command, describeCommand, type ReadModel } from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import type { DispatchOptions } from './dispatch-types';

/**
 * What the toast of a command says; null: it has none. The gesture's own text comes before the
 * description, which reads the model as it is before the command is applied.
 */
export const toastMessageOf = (
  command: Command,
  model: ReadModel,
  { undoable = true, message }: DispatchOptions,
): MessageRef | null => {
  if (!undoable) return null;
  if (message !== undefined) return message;
  const description = describeCommand(command, model);
  return description?.ok === true ? description.message : null;
};
