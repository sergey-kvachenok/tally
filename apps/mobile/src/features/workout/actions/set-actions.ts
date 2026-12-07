import { COMMAND_KIND } from '@tally/shared/commands';
import { SET_TYPE, SET_TYPE_SOURCE } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';
import { setsOf } from '@/lib/store/views';

import { nextSetNo } from '../lib/card-sets';
import { cardViewNow } from './active-row';
import { UI, type WorkoutActionDeps } from './action-deps';

const K = COMMAND_KIND;

/** Gestures on rows by id: "+ set", delete, the warm-up chip, RPE. */
export const createSetActions = (deps: WorkoutActionDeps) => ({
  addSet: (cardId: string) => {
    const view = cardViewNow(deps.getState(), cardId);
    if (view === null) return null;
    return deps.dispatch({
      kind: K.AddSet,
      source: UI,
      payload: ({ newId }) => ({
        setId: newId(),
        workoutExerciseId: cardId,
        setNo: nextSetNo(setsOf(deps.getState(), cardId)),
        roundNo: null,
        setType: SET_TYPE.Work,
        typeSource: SET_TYPE_SOURCE.Auto,
        inputUnit: view.unit,
        plannedWeightKg: null,
        plannedReps: null,
        plannedSeconds: null,
        plannedRestSec: null,
      }),
    });
  },
  deleteSet: (cardId: string, setId: string) =>
    deps.dispatch({ kind: K.DeleteSet, source: UI, payload: { setId, workoutExerciseId: cardId } }),
  /** The chip or the number: work ↔ warm-up by hand; the automatic rule leaves it alone after. */
  toggleWarmup: (cardId: string, setId: string) => {
    const set = deps.getState().setsById[setId];
    if (set === undefined) return null;
    deps.haptic(HAPTIC.Light);
    const setType = set.setType === SET_TYPE.Warmup ? SET_TYPE.Work : SET_TYPE.Warmup;
    return deps.dispatch({
      kind: K.SetSetType,
      source: UI,
      payload: { setId, workoutExerciseId: cardId, setType, typeSource: SET_TYPE_SOURCE.Manual },
    });
  },
  setRpe: (cardId: string, setId: string, rpe: number | null) => {
    deps.haptic(HAPTIC.Light);
    return deps.dispatch({
      kind: K.SetRpe,
      source: UI,
      payload: { setId, workoutExerciseId: cardId, rpe },
    });
  },
});
