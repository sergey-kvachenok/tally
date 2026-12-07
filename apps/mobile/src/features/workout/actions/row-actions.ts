import { COMMAND_KIND } from '@tally/shared/commands';
import { EXERCISE_TYPE, type WeightUnit } from '@tally/shared/model';

import { HAPTIC } from '@/lib/haptics/haptic-kind';

import { REPS_STEP, SECONDS_STEP } from '../constants';
import { hasDoneWork, pendingSetsOf } from '../lib/feed-order';
import type { CardView } from '../lib/feed-view';
import type { RowRef } from '../lib/next-active';
import { type NudgeDirection, nudge } from '../lib/stepper';
import { fromKg, toKg } from '../lib/weight-units';
import { type ActiveRow, activeRowNow } from './active-row';
import { UI, type WorkoutActionDeps } from './action-deps';
import { checkActiveRow } from './check';

const K = COMMAND_KIND;

/** The value fields of the active row the stepper and the keyboard change. */
export const ROW_FIELD = { Weight: 'weight', Reps: 'reps', Seconds: 'seconds' } as const;
export type RowField = (typeof ROW_FIELD)[keyof typeof ROW_FIELD];

const draftPatch = (field: RowField, value: number, unit: WeightUnit) =>
  field === ROW_FIELD.Weight
    ? { weightKg: toKg(value, unit), inputUnit: unit, inputValue: value }
    : field === ROW_FIELD.Reps
      ? { reps: Math.round(value) }
      : { seconds: Math.round(value) };

/** What the shown values of a row depend on. */
export type RowValuesSource = Pick<ActiveRow, 'draft' | 'placeholder'> & {
  readonly view: Pick<CardView, 'unit'>;
};

/** The typed value of a field (null = none) and its placeholder, in the display unit. */
const valuesOf = (row: RowValuesSource, field: RowField): [number | null, number | null] => {
  const { draft, placeholder, view } = row;
  if (field !== ROW_FIELD.Weight) {
    const key = field === ROW_FIELD.Reps ? 'reps' : 'seconds';
    return [draft?.[key] ?? null, placeholder?.[key] ?? null];
  }
  const typed =
    draft?.inputUnit === view.unit && draft.inputValue !== null
      ? draft.inputValue
      : draft?.weightKg == null
        ? null
        : fromKg(draft.weightKg, view.unit);
  const ph = placeholder?.weightKg ?? null;
  return [typed, ph === null ? null : fromKg(ph, view.unit)];
};

const stepOf = (row: ActiveRow, field: RowField): number =>
  field === ROW_FIELD.Weight ? row.view.step : field === ROW_FIELD.Reps ? REPS_STEP : SECONDS_STEP;

export { valuesOf as rowValuesOf };

/** Gestures of the active row: make a row active, type, step, "✓". */
export const createRowActions = (deps: WorkoutActionDeps) => {
  const setDraft = (row: ActiveRow, field: RowField, value: number) =>
    deps.dispatch({
      kind: K.SetDraft,
      source: UI,
      payload: {
        setId: row.set.id,
        workoutExerciseId: row.card.id,
        ...draftPatch(field, value, row.view.unit),
      },
    });
  const activate = (target: RowRef) => {
    const state = deps.getState();
    const current = activeRowNow(state);
    const left =
      current === null || current.card.id === target.cardId
        ? []
        : pendingSetsOf(state.setsByCard[current.card.id]);
    if (current !== null && left.length > 0 && hasDoneWork(state.setsByCard[current.card.id])) {
      const setIds = left.map((set) => set.id);
      deps.dispatch(
        {
          kind: K.MarkSetsNotDone,
          source: UI,
          payload: { workoutExerciseId: current.card.id, setIds },
        },
        { undoable: false },
      );
    }
    deps.haptic(HAPTIC.Light);
    return deps.dispatch({
      kind: K.ActivateRow,
      source: UI,
      payload: { setId: target.setId, workoutExerciseId: target.cardId },
    });
  };
  const type = (field: RowField, value: number) => {
    const row = activeRowNow(deps.getState());
    return row === null ? null : setDraft(row, field, value);
  };
  const step = (field: RowField, direction: NudgeDirection) => {
    const row = activeRowNow(deps.getState());
    if (row === null) return null;
    const [value, placeholder] = valuesOf(row, field);
    deps.haptic(HAPTIC.Light);
    return setDraft(row, field, nudge(value, placeholder, stepOf(row, field), direction));
  };
  const check = () => checkActiveRow(deps);
  const isTimed = () => activeRowNow(deps.getState())?.view.type === EXERCISE_TYPE.Time;
  return { activate, type, step, check, isTimed };
};
