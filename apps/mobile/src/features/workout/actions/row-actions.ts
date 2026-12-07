import { COMMAND_KIND } from '@tally/shared/commands';
import { SET_STATUS } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';

import type { RowRef } from '../lib/next-active';
import { activeRowNow } from './active-row';
import { UI, type WorkoutActionDeps } from './action-deps';
import { checkActiveRow } from './check';
import { draftPatch, type RowField } from './row-values';

const K = COMMAND_KIND;

/**
 * Gestures of the active row: make a row active, set a value (a released stepper, the
 * keyboard, a tapped placeholder, a cleared field), "✓". Making a done row active to fix it
 * remembers the row the user was on; "Save" goes back there. Leaving a card marks nothing.
 */
export const createRowActions = (deps: WorkoutActionDeps) => {
  let resume: RowRef | null = null;
  const activate = (target: RowRef) => {
    const state = deps.getState();
    const current = activeRowNow(state);
    // The row that is already active: nothing to write, nothing to notify.
    if (current?.set.id === target.setId) return null;
    const editing = state.setsById[target.setId]?.status === SET_STATUS.Done;
    if (editing && current !== null && current.set.status === SET_STATUS.Pending) {
      resume = { cardId: current.card.id, setId: current.set.id };
    }
    deps.haptic(HAPTIC.Light);
    return deps.dispatch({
      kind: K.ActivateRow,
      source: UI,
      payload: { setId: target.setId, workoutExerciseId: target.cardId },
    });
  };
  const setValue = (field: RowField, value: number | null) => {
    const row = activeRowNow(deps.getState());
    if (row === null) return null;
    return deps.dispatch({
      kind: K.SetDraft,
      source: UI,
      payload: {
        setId: row.set.id,
        workoutExerciseId: row.card.id,
        ...draftPatch(field, value, row.view.unit),
      },
    });
  };
  const check = () => {
    const result = deps.gesture(() => checkActiveRow(deps, resume));
    if (result?.ok === true && result.command.kind === K.EditSet) resume = null;
    return result;
  };
  return { activate, setValue, check };
};
