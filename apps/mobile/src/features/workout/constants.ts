import { SKIP_REASON, type SkipReason } from '@tally/shared/model';

// Workout screen constants (requirements "Экран тренировки"). Sizes live in the theme tokens;
// these are behaviour numbers: timings, counts, ratios.

/** Exact definition of the pound; the stored weight is always kg (requirements "Единицы веса"). */
export const KG_PER_LB = 0.45359237;
/** Weights are stored and shown to 0.01 (sets.weight_kg numeric(7, 2)). */
export const WEIGHT_FRACTION_DIGITS = 2;

/** Auto warm-up: lighter than this share of the heaviest set (requirements "Разминка"). */
export const WARMUP_WEIGHT_RATIO = 0.8;

/** Reps change by one; a time set by 5 s on the stepper. */
export const REPS_STEP = 1;
export const SECONDS_STEP = 5;

/** Long press on ±: first repeat after delayMs, then every intervalMs shrinking to minMs. */
export const STEPPER_REPEAT = {
  delayMs: 400,
  intervalMs: 160,
  minMs: 40,
  acceleration: 0.85,
} as const;

/** A card a new exercise brings when nothing says otherwise (prototype: three sets). */
export const DEFAULT_NEW_CARD_SETS = 3;

/** A swipe opens its button past this distance; the button closes by itself after the delay. */
export const SWIPE_OPEN_DP = 48;
export const SWIPE_AUTO_CLOSE_MS = 3_000;
/** After the last set of a card, the card folds this long after the next one opened. */
export const CARD_FOLD_DELAY_MS = 1_000;

/** The header clock and a running stopwatch tick once a second while the screen is open. */
export const CLOCK_TICK_MS = 1_000;

/** Skip reason chips under the "Skipped · Undo" toast, in screen order. */
export const SKIP_REASONS: readonly SkipReason[] = [
  SKIP_REASON.Busy,
  SKIP_REASON.Pain,
  SKIP_REASON.NoTime,
];

/** RPE buttons on a done row: 1..10 (10 = to failure); halves come with voice and S5. */
export const RPE_BUTTONS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
