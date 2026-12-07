import { COMMAND_KIND } from '@tally/shared/commands';
import { SET_TYPE, SET_TYPE_SOURCE, type WorkoutSet } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';

import { nextSetNo } from '../lib/card-sets';
import type { CardView } from '../lib/feed-view';
import { UI, type WorkoutActionDeps } from './action-deps';

const K = COMMAND_KIND;

const refOf = (card: CardView, set: WorkoutSet) => ({
  setId: set.id,
  workoutExerciseId: card.card.id,
});

/** Gestures on rows: "+ set", delete, the warm-up chip, RPE. */
export const createSetActions = (deps: WorkoutActionDeps) => ({
  addSet: (card: CardView) =>
    deps.dispatch({
      kind: K.AddSet,
      source: UI,
      payload: ({ newId }) => ({
        setId: newId(),
        workoutExerciseId: card.card.id,
        setNo: nextSetNo(deps.getState().setsByCard[card.card.id]),
        roundNo: null,
        setType: SET_TYPE.Work,
        typeSource: SET_TYPE_SOURCE.Auto,
        inputUnit: card.unit,
        plannedWeightKg: null,
        plannedReps: null,
        plannedSeconds: null,
        plannedRestSec: null,
      }),
    }),
  deleteSet: (card: CardView, set: WorkoutSet) =>
    deps.dispatch({ kind: K.DeleteSet, source: UI, payload: refOf(card, set) }),
  /** The chip or the number: work ↔ warm-up by hand; the automatic rule leaves it alone after. */
  toggleWarmup: (card: CardView, set: WorkoutSet) => {
    deps.haptic(HAPTIC.Light);
    const setType = set.setType === SET_TYPE.Warmup ? SET_TYPE.Work : SET_TYPE.Warmup;
    return deps.dispatch({
      kind: K.SetSetType,
      source: UI,
      payload: { ...refOf(card, set), setType, typeSource: SET_TYPE_SOURCE.Manual },
    });
  },
  setRpe: (card: CardView, set: WorkoutSet, rpe: number | null) => {
    deps.haptic(HAPTIC.Light);
    return deps.dispatch({ kind: K.SetRpe, source: UI, payload: { ...refOf(card, set), rpe } });
  },
});
