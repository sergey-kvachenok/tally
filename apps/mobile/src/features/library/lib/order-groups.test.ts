import { type GroupKey, MUSCLE_GROUPS, TABLE_NAME } from '@tally/shared/model';
import { draggedBefore } from '@tally/shared/testing';
import { expect, it } from 'vitest';

import { countingDb } from '@/lib/db/testing/counting-db';
import { createHarness, openSettingsDb } from '@/lib/store/testing/harness';

import { groupsOf } from './library';
import { orderGroups } from './order-groups';

it('a new order of the groups is written in the same few statements, however many moved', () => {
  const db = countingDb(openSettingsDb());
  const { dispatch, store } = createHarness(db);
  const statementsOf = (keys: readonly GroupKey[]) => {
    const input = orderGroups(keys, groupsOf(store.getState()));
    db.reset();
    expect(dispatch(input).ok).toBe(true);
    return db.byOp();
  };
  // The first gesture on a table also reads its columns.
  statementsOf(draggedBefore(MUSCLE_GROUPS, 'upper_back', 'chest'));
  const two = statementsOf(MUSCLE_GROUPS);
  expect(statementsOf(draggedBefore(MUSCLE_GROUPS, 'chest', null))).toEqual(two);
  expect(two).toMatchObject({ [`insert ${TABLE_NAME.GroupPlaces}`]: 1 });
  expect(Object.values(store.getState().groupPlaces)).toHaveLength(12);
});
