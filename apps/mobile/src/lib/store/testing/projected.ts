import { TEST_ID } from '@tally/shared/testing';
import { expect } from 'vitest';

import { createSqliteReadModel } from '../../db/sqlite-read-model';
import { type AppState, EMPTY_PROJECTION, type Projection } from '../app-state';
import { projectModel } from '../project-model';
import type { Harness } from './harness';

// The approved comparison of the point updates with the full projection (decisions/deliberate-twins.md,
// "Store projection"), and the picks of its random gestures.

/** Every slice of the projection, without the state of the sync. */
export const projectionOf = (state: AppState): object =>
  Object.fromEntries(
    (Object.keys(EMPTY_PROJECTION) as (keyof Projection)[]).map((slice) => [slice, state[slice]]),
  );

export const expectProjected = ({ db, store }: Pick<Harness, 'db' | 'store'>): void => {
  const model = createSqliteReadModel(db, TEST_ID.User);
  expect(projectionOf(store.getState())).toEqual(projectModel(model, EMPTY_PROJECTION));
};

/** Gives the next number below `n` of a Lehmer generator started with `seed`. */
export const seededPick = (seed: number): ((n: number) => number) => {
  let state = seed;
  return (n) => (state = (state * 48_271) % 2_147_483_647) % n;
};
