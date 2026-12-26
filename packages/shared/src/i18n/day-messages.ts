import type { MessageRef } from './format';
import { MESSAGE_KEY, type MessageKey } from './keys';

/** The short names of the months, as they stand beside a day. */
const MONTHS: readonly MessageKey[] = [
  MESSAGE_KEY.MonthJan,
  MESSAGE_KEY.MonthFeb,
  MESSAGE_KEY.MonthMar,
  MESSAGE_KEY.MonthApr,
  MESSAGE_KEY.MonthMay,
  MESSAGE_KEY.MonthJun,
  MESSAGE_KEY.MonthJul,
  MESSAGE_KEY.MonthAug,
  MESSAGE_KEY.MonthSep,
  MESSAGE_KEY.MonthOct,
  MESSAGE_KEY.MonthNov,
  MESSAGE_KEY.MonthDec,
];

/**
 * A day of the calendar (YYYY-MM-DD) in a line: «1 дек», and of another year than `today`, «5 ноя 2025»
 * (requirements 7 «Год»). Both are days where the user was, so no zone is asked.
 */
export const dayMessage = (localDay: string, today: string): MessageRef => {
  const [year, month, day] = localDay.split('-').map(Number);
  const name = month === undefined ? undefined : MONTHS[month - 1];
  // A stored day always is one (`localDaySchema`).
  if (year === undefined || day === undefined || name === undefined) {
    throw new Error(`not a day: ${localDay}`);
  }
  const inMonth = { day, month: { key: name } };
  return today.startsWith(localDay.slice(0, 'YYYY'.length))
    ? { key: MESSAGE_KEY.DayOfThisYear, params: inMonth }
    : { key: MESSAGE_KEY.DayOfYear, params: { ...inMonth, year } };
};
