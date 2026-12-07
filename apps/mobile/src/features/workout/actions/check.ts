import { COMMAND_KIND } from '@tally/shared/commands';
import {
  EXERCISE_TYPE,
  REORDER_SOURCE,
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
} from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';
import type { DispatchResult } from '@/lib/store/dispatch-types';

import { orderAfterFirstCheck } from '../lib/auto-reorder';
import { autoTypeChanges } from '../lib/auto-warmup';
import { feedOrder } from '../lib/feed-order';
import { activeRowOf } from '../lib/feed-view';
import { lastDoneAt, logSetPayloadOf } from '../lib/log-set';
import { nextActiveRow, type RowRef } from '../lib/next-active';
import { elapsedSec } from '../lib/stopwatch';
import { type ActiveRow, activeRowNow } from './active-row';
import { UI, type WorkoutActionDeps } from './action-deps';

// "✓" (requirements "Что делает «✓»"): log the row (placeholders as fact), recompute the
// automatic warm-up, lift the card on its first work set, move the active row forward. A
// timed set's first "✓" starts its stopwatch; a done row's "✓" is "Save" (EditSet).

const K = COMMAND_KIND;

const activateRow = (deps: WorkoutActionDeps, target: RowRef | null): void => {
  if (target === null) return;
  deps.dispatch({
    kind: K.ActivateRow,
    source: UI,
    payload: { setId: target.setId, workoutExerciseId: target.cardId },
  });
};

const retypeWarmups = (deps: WorkoutActionDeps, cardId: string): void => {
  for (const change of autoTypeChanges(deps.getState().setsByCard[cardId] ?? [])) {
    const payload = {
      setId: change.setId,
      workoutExerciseId: cardId,
      setType: change.setType,
      typeSource: SET_TYPE_SOURCE.Auto,
    };
    deps.dispatch({ kind: K.SetSetType, source: UI, payload }, { undoable: false });
  }
};

const afterLog = (
  deps: WorkoutActionDeps,
  row: ActiveRow,
  before: ReturnType<WorkoutActionDeps['getState']>,
): void => {
  if (row.view.type === EXERCISE_TYPE.WeightReps) retypeWarmups(deps, row.card.id);
  const logged = deps.getState().setsByCard[row.card.id]?.find((set) => set.id === row.set.id);
  const order =
    logged?.setType === SET_TYPE.Warmup
      ? null
      : orderAfterFirstCheck(before.exercises, before.setsByCard, row.card.id);
  if (order !== null) {
    const payload = { workoutId: row.workout.id, order: [...order], source: REORDER_SOURCE.Auto };
    deps.dispatch({ kind: K.ReorderExercise, source: UI, payload });
  }
  const after = deps.getState();
  activateRow(
    deps,
    nextActiveRow(feedOrder(after.exercises), after.setsByCard, {
      cardId: row.card.id,
      setId: row.set.id,
    }),
  );
};

const saveEdit = (deps: WorkoutActionDeps, row: ActiveRow): DispatchResult | null => {
  const { draft } = row;
  const fields =
    draft === null
      ? {}
      : Object.fromEntries(
          (['weightKg', 'reps', 'seconds', 'inputUnit', 'inputValue'] as const)
            .filter((key) => draft[key] !== null)
            .map((key) => [key, draft[key]]),
        );
  const result =
    Object.keys(fields).length === 0
      ? null
      : deps.dispatch({
          kind: K.EditSet,
          source: UI,
          payload: { setId: row.set.id, workoutExerciseId: row.card.id, ...fields },
        });
  deps.haptic(HAPTIC.Medium);
  const state = deps.getState();
  activateRow(deps, activeRowOf(feedOrder(state.exercises), state.setsByCard, null));
  return result;
};

export const checkActiveRow = (deps: WorkoutActionDeps): DispatchResult | null => {
  const before = deps.getState();
  const row = activeRowNow(before);
  if (row === null) return null;
  if (row.set.status === SET_STATUS.Done) return saveEdit(deps, row);
  const { startedAt } = row.set;
  if (row.view.type === EXERCISE_TYPE.Time && startedAt === null) {
    deps.haptic(HAPTIC.Medium);
    const ref = { setId: row.set.id, workoutExerciseId: row.card.id };
    return deps.dispatch({
      kind: K.StartSet,
      source: UI,
      payload: ({ now }) => ({ ...ref, startedAt: now }),
    });
  }
  const source = { ...row, unit: row.view.unit, previousDoneAt: lastDoneAt(before.setsByCard) };
  const result = deps.dispatch({
    kind: K.LogSet,
    source: UI,
    payload: ({ now }) =>
      logSetPayloadOf(
        startedAt === null
          ? source
          : { ...source, seconds: elapsedSec(startedAt, Date.parse(now)) },
        now,
      ),
  });
  if (!result.ok) return result;
  deps.haptic(HAPTIC.Medium);
  afterLog(deps, row, before);
  return result;
};
