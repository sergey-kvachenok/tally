import { EXERCISE_TYPE, type ExerciseType, type WeightUnit } from '@tally/shared/model';

import { REPS_STEP, SECONDS_STEP } from '../constants';
import type { SetValues } from '../lib/placeholders';
import { fromKg, toKg } from '../lib/weight-units';
import type { ActiveRow } from './active-row';

/** The value fields of the active row the stepper and the keyboard change. */
export const ROW_FIELD = { Weight: 'weight', Reps: 'reps', Seconds: 'seconds' } as const;
export type RowField = (typeof ROW_FIELD)[keyof typeof ROW_FIELD];

/** What the shown values of a row depend on. */
export type RowValuesSource = Pick<ActiveRow, 'draft' | 'placeholder'> & {
  readonly view: { readonly unit: WeightUnit };
};

type DraftFields =
  | { readonly weightKg: null; readonly inputValue: null }
  | { readonly weightKg: number; readonly inputUnit: WeightUnit; readonly inputValue: number }
  | { readonly reps: number | null }
  | { readonly seconds: number | null };

/** The SetDraft fields of a typed value (null = back to the placeholder). */
export const draftPatch = (
  field: RowField,
  value: number | null,
  unit: WeightUnit,
): DraftFields => {
  if (field === ROW_FIELD.Weight) {
    return value === null
      ? { weightKg: null, inputValue: null }
      : { weightKg: toKg(value, unit), inputUnit: unit, inputValue: value };
  }
  const rounded = value === null ? null : Math.round(value);
  return field === ROW_FIELD.Reps ? { reps: rounded } : { seconds: rounded };
};

/** The typed value of a field (null = none) and its placeholder, in the display unit. */
export const rowValuesOf = (
  row: RowValuesSource,
  field: RowField,
): [number | null, number | null] => {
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

/** The ± step of a field: the exercise's weight step in its unit, one rep, five seconds. */
export const stepOfField = (step: number, field: RowField): number =>
  field === ROW_FIELD.Weight ? step : field === ROW_FIELD.Reps ? REPS_STEP : SECONDS_STEP;

/**
 * "✓" has something to record: a timed set always (its stopwatch), otherwise reps typed or
 * offered by the placeholder. Nothing to record = the button is disabled and "✓" refuses.
 */
export const canLog = (
  type: ExerciseType,
  draft: ActiveRow['draft'],
  placeholder: SetValues | null,
): boolean => type === EXERCISE_TYPE.Time || (draft?.reps ?? placeholder?.reps ?? null) !== null;
