import { formatNumber, MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';
import type { KeyboardTypeOptions } from 'react-native';

import { formatMinutesSeconds, parseMinutesSeconds } from './minutes-seconds';

// How each kind of a number is written and typed (requirements 4.6 «Ввод с клавиатуры»). A dot and a
// comma are equal in a typed one.

const DECIMAL = /^\d+(?:[.,]\d+)?$/;
const SIGNED = /^[+−-]?\d+(?:[.,]\d+)?$/;
const WHOLE = /^\d+$/;
const MINUS = '−';

export type NumberKind = {
  readonly keyboardType: KeyboardTypeOptions;
  readonly format: (locale: Locale, value: number) => string;
  /** The number of a typed text; null when the text is not of the kind. */
  readonly parse: (text: string) => number | null;
  /** What is said of a text that is not of the kind. */
  readonly wrong: MessageKey;
};

const numberOf = (text: string): number =>
  // Adding 0 makes a typed «−0» the 0 it means.
  Number(text.replace(',', '.').replace(MINUS, '-')) + 0;

const signOf = (value: number): string => {
  if (value === 0) return '';
  return value > 0 ? '+' : MINUS;
};

export const NUMBER_KIND = {
  Decimal: {
    keyboardType: 'decimal-pad',
    format: formatNumber,
    parse: (text) => (DECIMAL.test(text) ? numberOf(text) : null),
    wrong: MESSAGE_KEY.ToastWrongNumber,
  },
  /** An added weight says which way it goes: «+10», «−20», «0». */
  Signed: {
    // The only number keyboard of Android with a minus.
    keyboardType: 'numeric',
    format: (locale, value) => `${signOf(value)}${formatNumber(locale, Math.abs(value))}`,
    parse: (text) => (SIGNED.test(text) ? numberOf(text) : null),
    wrong: MESSAGE_KEY.ToastWrongAddedWeight,
  },
  Whole: {
    keyboardType: 'number-pad',
    format: (_locale, value) => String(value),
    parse: (text) => (WHOLE.test(text) ? Number(text) : null),
    wrong: MESSAGE_KEY.ToastWrongWhole,
  },
  Time: {
    // Digits with a dot or a comma, which stand for «:» (minutes-seconds.ts).
    keyboardType: 'decimal-pad',
    format: (_locale, value) => formatMinutesSeconds(value),
    parse: parseMinutesSeconds,
    wrong: MESSAGE_KEY.ToastWrongTime,
  },
} as const satisfies Readonly<Record<string, NumberKind>>;
