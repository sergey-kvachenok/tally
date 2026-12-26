import type { Clock } from '@tally/shared/commands';
import { MS_PER_MINUTE, type ZoneOffset } from '@tally/shared/workout';

/** The app's one wall clock, injected into dispatch; domain code never reads time. */
export const systemClock: Clock = () => new Date();

/** The clock on the wall in numbers, read by part. Never shown, so not in the language of the app. */
const WALL_CLOCK = {
  locale: 'en-US',
  options: {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  },
} as const;

/**
 * The time zone of the phone, as it is at an instant; injected with the clock. Not `getTimezoneOffset`:
 * when the phone changes its zone while the app is alive, Hermes goes on answering with the old one for a
 * time (measured on Android). `Intl` has the new one at once, but only in a formatter made since, so none
 * is kept.
 */
export const systemZone: ZoneOffset = (at) => {
  // eslint-disable-next-line no-restricted-syntax -- the one reader of the zone; a kept one goes stale
  const parts = new Intl.DateTimeFormat(WALL_CLOCK.locale, WALL_CLOCK.options).formatToParts(at);
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);
  const [year, month, day] = [read('year'), read('month') - 1, read('day')];
  const wall = Date.UTC(year, month, day, read('hour'), read('minute'), read('second'));
  // The parts have no thousandths, which the rounding makes up for.
  return Math.round((wall - at.getTime()) / MS_PER_MINUTE);
};
