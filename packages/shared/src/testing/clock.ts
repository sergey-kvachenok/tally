import type { Clock } from '../commands/apply/apply-result';

/** The instant every test starts from (UTC). */
export const TEST_NOW = '2026-01-05T10:00:00.000Z';
/** Its day where the tests are, which is UTC. */
export const TEST_DAY = '2026-01-05';
export const TEST_ZONE = (): number => 0;

const MS_PER_SECOND = 1_000;

/** ISO timestamp `seconds` after TEST_NOW (negative = before). */
export const testIsoAt = (seconds: number): string =>
  new Date(Date.parse(TEST_NOW) + seconds * MS_PER_SECOND).toISOString();

/** A clock that always answers the same instant. */
export const fixedClock =
  (iso: string = TEST_NOW): Clock =>
  () =>
    new Date(iso);
