import { describe, expect, it } from 'vitest';

import { NO_GROUP } from '../model/group';
import { makeArchivedGroup, makeGroupPlace, makeOwnGroup, testUuid } from '../testing';
import {
  groupOf,
  type GroupRows,
  groupsInOrder,
  listOf,
  movedGroups,
  nextGroupPlace,
} from './groups';

const OWN = testUuid(40);
const OTHER = testUuid(43);
const NONE: GroupRows = { own: [], places: [], archived: [] };
const chestIn = (position: number) =>
  makeGroupPlace({ id: testUuid(44), muscleGroup: 'chest', ownGroupId: null, position });
const keysOf = (rows: GroupRows) => groupsInOrder(rows).map(({ key }) => key);

const KEYS =
  'chest upper_back lats shoulders biceps triceps forearms core quads hamstrings glutes calves';
/** The live keys with `key` taken out and put before `before`. */
const put = (keys: readonly string[], key: string, before: string) =>
  keys
    .filter((other) => other !== key)
    .flatMap((other) => (other === before ? [key, other] : other));

describe('the places of a new order', () => {
  const muscles = KEYS.split(' ');

  it('are given to the groups between the old and the new turn, and to no other', () => {
    expect(movedGroups(NONE, put(muscles, 'chest', 'shoulders'))).toEqual([
      { key: 'upper_back', place: 0 },
      { key: 'lats', place: 1 },
      { key: 'chest', place: 2 },
    ]);
  });

  it('are none when the order is the present one, gaps and a missing place left as they are', () => {
    const rows = { ...NONE, own: [makeOwnGroup()], places: [chestIn(40)] };
    expect(movedGroups(rows, keysOf(rows))).toEqual([]);
  });

  it('keep the turn of a group in the archive', () => {
    const rows = {
      ...NONE,
      archived: [makeArchivedGroup({ muscleGroup: 'lats', ownGroupId: null })],
    };
    const live = muscles.filter((key) => key !== 'lats');
    expect(movedGroups(rows, put(live, 'biceps', 'chest'))).toEqual([
      { key: 'biceps', place: 0 },
      { key: 'chest', place: 1 },
      { key: 'upper_back', place: 3 },
      { key: 'shoulders', place: 4 },
    ]);
  });

  it('leave a gap where it is', () => {
    const own = [makeOwnGroup()];
    const rows = { ...NONE, own, places: [makeGroupPlace({ position: 20 })] };
    expect(movedGroups(rows, put(keysOf(rows), OWN, 'calves'))).toEqual([
      { key: OWN, place: 11 },
      { key: 'calves', place: 20 },
    ]);
  });

  it('are given to groups without one and to groups at one place, one in the archive too', () => {
    const own = [makeOwnGroup(), makeOwnGroup({ id: OTHER, name: 'Дома' })];
    const rows = {
      own,
      places: [chestIn(1)],
      archived: [makeArchivedGroup()],
    };
    // «Грудь» and «Верх спины» are both at 1; neither own group has a place, and the first is archived.
    expect(keysOf(rows).slice(0, 2)).toEqual(['chest', 'upper_back']);
    expect(keysOf(rows).slice(-2)).toEqual([OWN, OTHER]);
    const live = keysOf(rows).filter((key) => key !== OWN);
    expect(movedGroups(rows, put(live, OTHER, 'calves'))).toEqual(
      [
        { key: 'upper_back', place: 2 },
        { key: 'lats', place: 3 },
        { key: 'shoulders', place: 4 },
        { key: 'biceps', place: 5 },
        { key: 'triceps', place: 6 },
        { key: 'forearms', place: 7 },
        { key: 'core', place: 8 },
        { key: 'quads', place: 9 },
        { key: 'hamstrings', place: 10 },
        { key: 'glutes', place: 11 },
        { key: OTHER, place: 12 },
        { key: OWN, place: 13 },
        { key: 'calves', place: 14 },
      ].sort((a, b) => a.place - b.place),
    );
  });
});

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
