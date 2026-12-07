import { COMMAND_KIND } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { REORDER_SOURCE, WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';
import type { DispatchResult } from '@/lib/store/dispatch-types';
import { setsOf } from '@/lib/store/views';

import { addCardInput, replaceInputs } from '../lib/card-commands';
import { cardViewNow } from './active-row';
import { UI, type WorkoutActionDeps } from './action-deps';
import { type ExerciseChoice, exerciseEdit, exerciseIdOf } from './exercise-choice';

const K = COMMAND_KIND;

/** Gestures on cards by id: add, replace, skip, bring back, remove, reorder, step and unit. */
export const createCardActions = (deps: WorkoutActionDeps) => {
  const workout = () => deps.getState().workout;
  const card =
    (id: string) =>
    (kind: typeof K.SkipExercise | typeof K.UnskipExercise | typeof K.RemoveExercise) =>
      kind === K.SkipExercise
        ? deps.dispatch({
            kind,
            source: UI,
            payload: ({ now }) => ({ workoutExerciseId: id, skippedAt: now }),
          })
        : deps.dispatch({ kind, source: UI, payload: { workoutExerciseId: id } });
  const upsert = (
    cardId: string,
    patch: (unit: WeightUnit) => Parameters<typeof exerciseEdit>[1],
  ) => {
    const view = cardViewNow(deps.getState(), cardId);
    if (view?.exercise == null) return null;
    return deps.dispatch({
      kind: K.UpsertExercise,
      source: UI,
      payload: exerciseEdit(view.exercise, patch(view.unit)),
    });
  };
  const addExercise = (choice: ExerciseChoice): DispatchResult | null =>
    deps.gesture(() => {
      const w = workout();
      const exerciseId = w === null ? null : exerciseIdOf(deps, choice);
      if (w === null || exerciseId === null) return null;
      const position = deps.getState().cardIds.length;
      return deps.dispatch(
        addCardInput({ workoutId: w.id, exerciseId, position, unit: w.displayUnit }),
      );
    });
  /** "Replace": one gesture (one command or a group) under one toast; done sets stay. */
  const replace = (cardId: string, choice: ExerciseChoice): readonly DispatchResult[] =>
    deps.gesture(() => {
      const view = cardViewNow(deps.getState(), cardId);
      const exerciseId = view === null ? null : exerciseIdOf(deps, choice);
      if (view === null || exerciseId === null) return [];
      const sets = setsOf(deps.getState(), cardId);
      const inputs = replaceInputs(view.card, sets, exerciseId, view.unit);
      return deps.group(inputs, { key: MESSAGE_KEY.ToastReplaceExercise });
    });
  const reorder = (order: readonly string[]) => {
    const w = workout();
    if (w === null) return null;
    deps.haptic(HAPTIC.Light);
    const payload = { workoutId: w.id, order: [...order], source: REORDER_SOURCE.Manual };
    return deps.dispatch({ kind: K.ReorderExercise, source: UI, payload });
  };
  return {
    addExercise,
    replace,
    reorder,
    skip: (cardId: string) => card(cardId)(K.SkipExercise),
    unskip: (cardId: string) => card(cardId)(K.UnskipExercise),
    remove: (cardId: string) => card(cardId)(K.RemoveExercise),
    /** Step chip: the step of the card's unit, kept in the library row. */
    setStep: (cardId: string, step: number) =>
      upsert(cardId, (unit) => (unit === WEIGHT_UNIT.Kg ? { stepKg: step } : { stepLb: step })),
    setExerciseUnit: (cardId: string, unit: WeightUnit) =>
      upsert(cardId, () => ({ displayUnit: unit })),
    /** "⋯" → kg / lb: today's workout, for exercises without a unit of their own. */
    setWorkoutUnit: (unit: WeightUnit) => {
      const w = workout();
      if (w === null) return null;
      return deps.dispatch({
        kind: K.EditWorkout,
        source: UI,
        payload: { workoutId: w.id, displayUnit: unit },
      });
    },
  };
};
