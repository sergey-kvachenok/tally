const SEC_PER_MIN = 60;
const MIN_PER_HOUR = 60;
// The number keyboard has no colon: a dot or a comma stands for it (requirements 4.6).
const MINUTES_SECONDS = /^(\d+)[:.,]([0-5]\d)$/;
const WHOLE_SECONDS = /^\d+$/;

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** Seconds as «мин:сек»: 90 → "1:30". */
export const formatMinutesSeconds = (sec: number): string =>
  `${Math.floor(sec / SEC_PER_MIN)}:${twoDigits(sec % SEC_PER_MIN)}`;

/** A running time: «12:34», and from an hour on with it: «1:02:03». */
export const formatRunningTime = (sec: number): string => {
  const min = Math.floor(sec / SEC_PER_MIN);
  if (min < MIN_PER_HOUR) return formatMinutesSeconds(sec);
  const rest = `${twoDigits(min % MIN_PER_HOUR)}:${twoDigits(sec % SEC_PER_MIN)}`;
  return `${Math.floor(min / MIN_PER_HOUR)}:${rest}`;
};

/** A typed "1:30" ("1.30", "1,30") or whole seconds ("90"); null when the text is neither. */
export const parseMinutesSeconds = (text: string): number | null => {
  const [, minutes, seconds] = MINUTES_SECONDS.exec(text) ?? [];
  if (minutes !== undefined && seconds !== undefined)
    return Number(minutes) * SEC_PER_MIN + Number(seconds);
  return WHOLE_SECONDS.test(text) ? Number(text) : null;
};
