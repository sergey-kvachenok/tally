// Held ± repeats with acceleration (UI principles: one mechanic for every number). The first
// repeat waits delayMs, then each one comes sooner down to minMs.

export const STEPPER_REPEAT = {
  delayMs: 400,
  intervalMs: 160,
  minMs: 40,
  acceleration: 0.85,
} as const;

/** Delay before the n-th automatic repeat (n from 0). */
export const repeatDelayMs = (n: number): number =>
  n === 0
    ? STEPPER_REPEAT.delayMs
    : Math.max(
        STEPPER_REPEAT.minMs,
        Math.round(STEPPER_REPEAT.intervalMs * STEPPER_REPEAT.acceleration ** (n - 1)),
      );
