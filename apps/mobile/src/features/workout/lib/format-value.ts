import type { Locale, WeightUnit } from '@tally/shared/model';

import { WEIGHT_FRACTION_DIGITS } from '../constants';
import type { SetValues } from './placeholders';
import { formatDuration } from './stopwatch';
import { fromKg } from './weight-units';

// Numbers as the rows show them: the locale's decimal separator (82,5 in ru and pl), at most two
// decimals, the weight in the card's unit, a time as m:ss.

export const formatNumber = (locale: Locale, value: number): string =>
  new Intl.NumberFormat(locale, {
    maximumFractionDigits: WEIGHT_FRACTION_DIGITS,
    useGrouping: false,
  }).format(value);

/** The weight column of a row in `unit`; '' when there is none. */
export const formatWeight = (locale: Locale, kg: number | null, unit: WeightUnit): string =>
  kg === null ? '' : formatNumber(locale, fromKg(kg, unit));

/** The first column and the second of a row: weight and reps, or the time. */
export const rowColumns = (
  locale: Locale,
  values: SetValues | null,
  unit: WeightUnit,
  timed: boolean,
): readonly [string, string] => {
  if (values === null) return ['', ''];
  if (timed) return [values.seconds === null ? '' : formatDuration(values.seconds), ''];
  return [
    formatWeight(locale, values.weightKg, unit),
    values.reps === null ? '' : String(values.reps),
  ];
};
