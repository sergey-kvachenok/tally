import {
  MESSAGE_KEY,
  type MessageKey,
  type MessageRef,
  numberFormatOf,
  pluralRulesOf,
} from '@tally/shared/i18n';
import { type Locale, WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';

import type { SetValues } from './placeholders';
import { formatDuration } from './stopwatch';
import { fromKg } from './weight-units';

// Numbers as the rows show them: the locale's decimal separator (82,5 in ru and pl), at most two
// decimals, the weight in the card's unit, a time as m:ss.

export const formatNumber = (locale: Locale, value: number): string =>
  numberFormatOf(locale).format(value);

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

const SETS_WORD = {
  one: MESSAGE_KEY.SetsOne,
  few: MESSAGE_KEY.SetsFew,
  many: MESSAGE_KEY.SetsMany,
  other: MESSAGE_KEY.SetsOther,
} as const;

/** The sets word for a count ("подход / подхода / подходов" in ru), by the locale's plural rules. */
export const setsWordKey = (locale: Locale, count: number): MessageKey => {
  const category = pluralRulesOf(locale).select(count);
  return category in SETS_WORD ? SETS_WORD[category as keyof typeof SETS_WORD] : SETS_WORD.other;
};

export type SummaryValues = {
  readonly count: number;
  readonly done: boolean;
  readonly weightKg: number | null;
  readonly reps: number | null;
  readonly seconds: number | null;
};

/** The folded card's line (requirements "Feed"): "3 подхода · 100 кг" (3 sets · 100 kg), "3 × 1:00" as time. */
export const cardSummaryRef = (
  locale: Locale,
  summary: SummaryValues,
  unit: WeightUnit,
  timed: boolean,
): MessageRef => {
  const sets = { key: setsWordKey(locale, summary.count) };
  const unitRef = { key: unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb };
  const value: MessageRef | string | null = timed
    ? summary.seconds === null
      ? null
      : formatDuration(summary.seconds)
    : summary.weightKg !== null
      ? formatWeight(locale, summary.weightKg, unit)
      : summary.reps === null
        ? null
        : String(summary.reps);
  if (value === null)
    return { key: MESSAGE_KEY.CardSummaryCount, params: { count: summary.count, sets } };
  const withUnit =
    !timed && summary.weightKg !== null
      ? {
          key: MESSAGE_KEY.UnitValue,
          params: { value: formatWeight(locale, summary.weightKg, unit), unit: unitRef },
        }
      : !timed
        ? { key: MESSAGE_KEY.RepsValue, params: { value: String(summary.reps) } }
        : value;
  return { key: MESSAGE_KEY.CardSummary, params: { count: summary.count, sets, value: withUnit } };
};
