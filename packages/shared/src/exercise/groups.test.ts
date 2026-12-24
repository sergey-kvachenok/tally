import { describe, expect, it } from 'vitest';

import { NO_GROUP } from '../model/group';
import { makeArchivedGroup, makeGroupPlace, makeOwnGroup, testUuid } from '../testing';
import { groupOf, type GroupRows, groupsInOrder, listOf, nextGroupPlace } from './groups';

const OWN = testUuid(40);
const OTHER = testUuid(43);
const NONE: GroupRows = { own: [], places: [], archived: [] };
const chestIn = (position: number) =>
  makeGroupPlace({ id: testUuid(44), muscleGroup: 'chest', ownGroupId: null, position });
const keysOf = (rows: GroupRows) => groupsInOrder(rows).map(({ key }) => key);

describe('the groups of the library', () => {
  it('are the muscle groups in the order of the requirements while nothing is changed', () => {
    expect(keysOf(NONE)).toEqual([
      'chest',
      'upper_back',
      'lats',
      'shoulders',
      'biceps',
      'triceps',
      'forearms',
      'core',
      'quads',
      'hamstrings',
      'glutes',
      'calves',
    ]);
    expect(nextGroupPlace([])).toBe(12);
  });

  it('have the own ones among them by their places; an own one without a place is the last', () => {
    const own = [makeOwnGroup({ id: OTHER, name: 'Дома' }), makeOwnGroup()];
    const places = [makeGroupPlace({ position: 13 }), chestIn(14)];
    const keys = keysOf({ ...NONE, own, places });
    expect(keys[0]).toBe('upper_back');
    expect(keys.slice(-4)).toEqual(['calves', OWN, 'chest', OTHER]);
    expect(nextGroupPlace(places)).toBe(15);
  });

  it('in the archive keep their places, and are said to be there', () => {
    const archived = [makeArchivedGroup({ muscleGroup: 'lats', ownGroupId: null })];
    const groups = groupsInOrder({ own: [makeOwnGroup()], places: [makeGroupPlace()], archived });
    expect(groups[2]).toEqual({ key: 'lats', ownName: null, isArchived: true });
    expect(groups[12]).toEqual({ key: OWN, ownName: 'Мои базовые', isArchived: false });
    expect(groups.filter(({ isArchived }) => isArchived)).toHaveLength(1);
  });

  it('list an exercise under its group, without one, or under cardio', () => {
    const groups = groupsInOrder({ ...NONE, own: [makeOwnGroup()] });
    const type = 'weight_reps';
    const own = { ...NO_GROUP, ownGroupId: OWN };
    expect(listOf(groups, { ...own, type }).ownName).toBe('Мои базовые');
    expect(listOf(groups, { ...NO_GROUP, muscleGroup: 'chest', type }).key).toBe('chest');
    expect(listOf(groups, { ...NO_GROUP, type }).key).toBe('none');
    expect(listOf(groups, { ...NO_GROUP, type: 'cardio' }).key).toBe('cardio');
    // The row of its group is not on this phone: it is shown, without a group.
    expect(groupOf([], own)).toBeNull();
    expect(listOf([], { ...own, type }).key).toBe('none');
  });
});
