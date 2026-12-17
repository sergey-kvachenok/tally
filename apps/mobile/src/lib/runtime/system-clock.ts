import type { Clock } from '@tally/shared/commands';

/** The app's one wall clock, injected into dispatch; domain code never reads time. */
export const systemClock: Clock = () => new Date();
