// The stopwatch of a timed set (requirements "Суперсеты, дропы, упражнения на время"): the
// first "✓" starts it, it counts up past the target, the second "✓" records the time. At the
// target one signal, then one every `interval` seconds over it (null = no repeat).

/** Whole seconds from startedAt to now; never negative. */
export const elapsedSec = (startedAt: string, nowMs: number): number =>
  Math.max(0, Math.floor((nowMs - Date.parse(startedAt)) / 1000));

/** How many signals are due after `elapsed` seconds (0 before the target). */
export const signalsDue = (
  elapsed: number,
  targetSec: number | null,
  intervalSec: number | null,
): number => {
  if (targetSec === null || targetSec <= 0 || elapsed < targetSec) return 0;
  return intervalSec === null ? 1 : 1 + Math.floor((elapsed - targetSec) / intervalSec);
};

/** "m:ss" of whole seconds. */
export const formatDuration = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
};
