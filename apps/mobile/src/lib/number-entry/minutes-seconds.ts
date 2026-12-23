const SEC_PER_MIN = 60;
// The number keyboard has no colon: a dot or a comma stands for it (requirements 4.6).
const MINUTES_SECONDS = /^(\d+)[:.,]([0-5]\d)$/;
const WHOLE_SECONDS = /^\d+$/;

/** Seconds as «мин:сек»: 90 → "1:30". */
export const formatMinutesSeconds = (sec: number): string =>
  `${Math.floor(sec / SEC_PER_MIN)}:${String(sec % SEC_PER_MIN).padStart(2, '0')}`;

/** A typed "1:30" ("1.30", "1,30") or whole seconds ("90"); null when the text is neither. */
export const parseMinutesSeconds = (text: string): number | null => {
  const [, minutes, seconds] = MINUTES_SECONDS.exec(text) ?? [];
  if (minutes !== undefined && seconds !== undefined)
    return Number(minutes) * SEC_PER_MIN + Number(seconds);
  return WHOLE_SECONDS.test(text) ? Number(text) : null;
};
