import type { Clock } from '../commands/apply/apply-result';

/** The instant every test starts from (UTC). */
export const TEST_NOW = '2026-01-05T10:00:00.000Z';

const MS_PER_SECOND = 1_000;

/** ISO timestamp `seconds` after `iso` (negative = before). */
export const isoAfter = (iso: string, seconds: number): string =>
  new Date(Date.parse(iso) + seconds * MS_PER_SECOND).toISOString();

/** ISO timestamp `seconds` after TEST_NOW (negative = before). */
export const testIsoAt = (seconds: number): string => isoAfter(TEST_NOW, seconds);

/** A clock that always answers the same instant. */
export const fixedClock =
  (iso: string = TEST_NOW): Clock =>
  () =>
    new Date(iso);
