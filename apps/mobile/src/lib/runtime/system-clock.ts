import type { Clock } from '@tally/shared/commands';
import type { ZoneOffset } from '@tally/shared/workout';

/** The app's one wall clock, injected into dispatch; domain code never reads time. */
export const systemClock: Clock = () => new Date();

/** The time zone of the phone, as it is at an instant; injected with the clock. */
export const systemZone: ZoneOffset = (at) => -at.getTimezoneOffset();
