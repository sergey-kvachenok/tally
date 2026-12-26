import {
  type Command,
  describeCommand,
  type ReadModel,
  REFUSAL_REASON,
  type RefusalReason,
} from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';

import { DISPATCH_FAILURE, type DispatchOptions, type DispatchResult } from './dispatch-types';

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

/** The workout of a gesture ended or went while its screen was open. */
const WORKOUT_GONE: ReadonlySet<RefusalReason> = new Set([
  REFUSAL_REASON.WorkoutNotFound,
  REFUSAL_REASON.WorkoutFinished,
]);

/** What the toast of a gesture that was not applied says: why, when it is something the user can tell. */
export const failureMessageOf = (result: DispatchResult | undefined): MessageRef => {
  const isGone =
    result?.ok === false &&
    result.reason === DISPATCH_FAILURE.Refused &&
    WORKOUT_GONE.has(result.refusal);
  return { key: isGone ? MESSAGE_KEY.ToastWorkoutGone : MESSAGE_KEY.ToastGestureFailed };
};
