import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';
import { type Locale, MEASURE_SCALE } from '@tally/shared/model';
import type { z } from 'zod';

import type { NumberKind } from './number-kind';
import type { StepDirection } from './step-direction';

// A number the user steps or types: what a tap of − and + makes of it, and which typed text is taken
// (requirements 4.6).

export type NumberRules = {
  readonly kind: NumberKind;
  /** One tap of − or +. */
  readonly step: number;
  readonly least: number;
  /** The one value allowed below `least`: no rest. */
  readonly none?: number;
  /** Absent when the requirements name none. */
  readonly most?: number;
  /** What is stored: a number inside the bounds that it refuses is not one of the kind. */
  readonly schema: z.ZodType<number | null>;
};

/** The number one tap away; an empty value counts from 0. Beyond `most` nothing changes. */
export const nextNumber = (
  { step, least, none, most }: NumberRules,
  value: number | null,
  direction: StepDirection,
): number | null => {
  // A sum of decimal steps has a binary tail; a stored number has none.
  const next = Number(((value ?? 0) + direction * step).toFixed(MEASURE_SCALE));
  if (most !== undefined && next > most) return value;
  return next < least ? (none ?? least) : next;
};

export type TypedNumber =
  | { readonly ok: true; readonly value: number | null }
  | { readonly ok: false; readonly message: MessageRef };

/** A typed number, empty for an emptied field, or why it is refused; nothing is ever corrected. */
export const readNumber = (
  { kind, least, none, most, schema }: Omit<NumberRules, 'step'>,
  text: string,
  locale: Locale,
): TypedNumber => {
  if (text === '') return { ok: true, value: null };
  const refused = (message: MessageRef): TypedNumber => ({ ok: false, message });
  const value = kind.parse(text);
  if (value === null) return refused({ key: kind.wrong });
  if (value < least && value !== none) {
    return refused({ key: MESSAGE_KEY.ToastTooSmall, params: { min: kind.format(locale, least) } });
  }
  if (most !== undefined && value > most) {
    return refused({ key: MESSAGE_KEY.ToastTooLarge, params: { max: kind.format(locale, most) } });
  }
  return schema.safeParse(value).success ? { ok: true, value } : refused({ key: kind.wrong });
};
