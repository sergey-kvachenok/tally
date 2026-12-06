import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS, type SetStatus } from '../../model/workout-constants';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplyResult } from './apply-result';
import { findCard, findSet, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, refuse, updateRow } from './row-change-builders';

type MarkKind = typeof COMMAND_KIND.MarkSetsNotDone | typeof COMMAND_KIND.MarkSetsPending;
type Flip = { readonly from: SetStatus; readonly to: SetStatus; readonly inverse: MarkKind };

/**
 * Sets of one card flip from one status to the other, all or none: a set on another card or
 * in another status refuses the whole command. The inverse flips the same sets back.
 */
const markSets = (model: ReadModel, command: CommandOf<MarkKind>, flip: Flip): ApplyResult => {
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

/** Moving on to the next exercise: the pending rows left behind stay grey (not done). */
export const applyMarkSetsNotDone: Applier<typeof COMMAND_KIND.MarkSetsNotDone> = (m, c) =>
  markSets(m, c, {
    from: SET_STATUS.Pending,
    to: SET_STATUS.NotDone,
    inverse: COMMAND_KIND.MarkSetsPending,
  });

/** Undo of MarkSetsNotDone: the rows are pending again. */
export const applyMarkSetsPending: Applier<typeof COMMAND_KIND.MarkSetsPending> = (m, c) =>
  markSets(m, c, {
    from: SET_STATUS.NotDone,
    to: SET_STATUS.Pending,
    inverse: COMMAND_KIND.MarkSetsNotDone,
  });
