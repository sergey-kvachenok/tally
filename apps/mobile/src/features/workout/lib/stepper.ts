import { roundWeight } from './weight-units';

// One mechanic for every number (UI principles): ± by the number's step; the first press on a
// row with a placeholder starts from the placeholder (100 → «+» → 102,5); never below zero.

export type NudgeDirection = 1 | -1;

/** The value after one press of ± from the typed value, else the placeholder, else zero. */
export const nudge = (
  value: number | null,
  placeholder: number | null,
  step: number,
  direction: NudgeDirection,
): number => roundWeight(Math.max(0, (value ?? placeholder ?? 0) + direction * step));
