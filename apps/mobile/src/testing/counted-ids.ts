import { testUuid } from '@tally/shared/testing';

// Tests only: stands in for lib/store/new-uuid.ts, with ids a test can name:
// vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const BEFORE_FIRST = 600;
let last = BEFORE_FIRST;

/** testUuid(601), then testUuid(602) and so on. */
export const newUuid = (): string => testUuid((last += 1));
export const restartIds = (): void => {
  last = BEFORE_FIRST;
};
