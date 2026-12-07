import { COMMAND_KIND } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { REORDER_SOURCE, type SkipReason, WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';
import type { DispatchResult } from '@/lib/store/dispatch-types';

import { addCardInput, replaceInputs } from '../lib/card-commands';
import type { CardView } from '../lib/feed-view';
import { UI, type WorkoutActionDeps } from './action-deps';
import { type ExerciseChoice, exerciseEdit, exerciseIdOf } from './exercise-choice';

const K = COMMAND_KIND;

/** Gestures on cards: add, replace, skip, bring back, remove, reorder, step and unit. */
export const createCardActions = (deps: WorkoutActionDeps) => {
  const workout = () => deps.getState().workout;
  const skip = (cardId: string, reason: SkipReason | null = null) =>
    deps.dispatch(
      {
        kind: K.SkipExercise,
        source: UI,
        payload: ({ now }) => ({ workoutExerciseId: cardId, reason, skippedAt: now }),
      },
      // A reason picked from the toast's chips keeps the toast and its "Undo".
      { undoable: reason === null },
    );
  const addExercise = (choice: ExerciseChoice): DispatchResult | null => {
    const w = workout();
    const exerciseId = w === null ? null : exerciseIdOf(deps, choice);
    if (w === null || exerciseId === null) return null;
    const position = deps.getState().exercises.length;
    return deps.dispatch(
      addCardInput({ workoutId: w.id, exerciseId, position, unit: w.displayUnit }),
    );
  };
  const replace = (card: CardView, choice: ExerciseChoice): readonly DispatchResult[] => {
    const exerciseId = exerciseIdOf(deps, choice);
    if (exerciseId === null) return [];
    const sets = deps.getState().setsByCard[card.card.id] ?? [];
    const inputs = replaceInputs(card.card, sets, exerciseId, card.unit);
    const [only] = inputs;
    if (inputs.length === 1 && only !== undefined)
      return deps.group([only], { key: MESSAGE_KEY.ToastReplaceExercise });
    return deps.group(inputs, { key: MESSAGE_KEY.ToastReplaceExercise });
  };
  return {
    skip,
    addExercise,
    replace,
    unskip: (card: CardView) =>
      deps.dispatch({
        kind: K.UnskipExercise,
        source: UI,
        payload: { workoutExerciseId: card.card.id },
      }),
    remove: (card: CardView) =>
      deps.dispatch({
        kind: K.RemoveExercise,
        source: UI,
        payload: { workoutExerciseId: card.card.id },
      }),
    reorder: (order: readonly string[]) => {
      const w = workout();
      if (w === null) return null;
      deps.haptic(HAPTIC.Light);
      return deps.dispatch({
        kind: K.ReorderExercise,
        source: UI,
        payload: { workoutId: w.id, order: [...order], source: REORDER_SOURCE.Manual },
      });
    },
    /** Step chip of the step panel: the step of the card's unit, kept in the library row. */
    setStep: (card: CardView, step: number) =>
      card.exercise === null
        ? null
        : deps.dispatch({
            kind: K.UpsertExercise,
            source: UI,
            payload: exerciseEdit(
              card.exercise,
              card.unit === WEIGHT_UNIT.Kg ? { stepKg: step } : { stepLb: step },
            ),
          }),
    setExerciseUnit: (card: CardView, unit: WeightUnit) =>
      card.exercise === null
        ? null
        : deps.dispatch({
            kind: K.UpsertExercise,
            source: UI,
            payload: exerciseEdit(card.exercise, { displayUnit: unit }),
          }),
    /** "⋯" → kg / lb: today's workout only; template and exercise stay as they are. */
    setWorkoutUnit: (unit: WeightUnit) => {
      const w = workout();
      return w === null
        ? null
        : deps.dispatch({
            kind: K.EditWorkout,
            source: UI,
            payload: { workoutId: w.id, displayUnit: unit },
          });
    },
  };
};
