import { TABLE_NAME } from '../../model/table-name';
import type { SetStatus } from '../../model/workout-constants';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyResult } from './apply-result';
import { findCard, findSet, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, refuse, updateRow } from './row-change-builders';

export type MarkKind = typeof COMMAND_KIND.MarkSetsNotDone | typeof COMMAND_KIND.MarkSetsPending;
export type Flip = { readonly from: SetStatus; readonly to: SetStatus; readonly inverse: MarkKind };

// Shared core of MarkSetsNotDone and MarkSetsPending.

/**
 * Sets of one card flip from one status to the other, all or none: a set on another card or
 * in another status refuses the whole command. The inverse flips the same sets back.
 */
export const markSets = (
  model: ReadModel,
  command: CommandOf<MarkKind>,
  flip: Flip,
): ApplyResult => {
  const { workoutExerciseId, setIds } = command.payload;
  const card = findCard(model, workoutExerciseId);
  if (isRefusal(card)) return card;
  for (const setId of setIds) {
    const set = findSet(model, { setId, workoutExerciseId });
    if (isRefusal(set)) return set;
    if (set.status !== flip.from) return refuse(REFUSAL_REASON.SetStatusMismatch);
  }
  const changes = setIds.map((id) => updateRow(TABLE_NAME.Sets, id, { status: flip.to }, command));
  return applied(changes, { kind: flip.inverse, payload: command.payload });
};
