import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { GROUP_NAME_MAX_LENGTH } from '../../model/exercise-constants';
import { groupFieldsOf, type GroupKey, MUSCLE_GROUPS, NO_GROUP } from '../../model/group';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  draggedBefore,
  fixedClock,
  makeArchivedGroup,
  makeCommand,
  makeExercise,
  makeGroupPlace,
  makeOwnGroup,
  type MemorySeed,
  roundTrip,
  TEST_ID,
  testUuid,
} from '../../testing';
import { describeCommand } from '../describe/describe-command';
import { parseCommand } from '../command';
import { COMMAND_KIND } from '../vocabulary';
import { knownGroups } from './known-groups';

const clock = fixedClock();
const GROUPS = TABLE_NAME.OwnGroups;
const PLACES = TABLE_NAME.GroupPlaces;
const ARCHIVED = TABLE_NAME.ArchivedGroups;
const CHEST = { ...NO_GROUP, muscleGroup: 'chest' } as const;
const OWN = { ...NO_GROUP, ownGroupId: TEST_ID.OwnGroup };
const SEED: MemorySeed = { [GROUPS]: [makeOwnGroup()], [PLACES]: [makeGroupPlace()] };

const create = (id: string = TEST_ID.OwnGroup, name = 'Мои базовые') =>
  makeCommand(COMMAND_KIND.CreateGroup, { id, placeId: TEST_ID.GroupPlace, name });
const rename = (id: string = TEST_ID.OwnGroup) =>
  makeCommand(COMMAND_KIND.RenameGroup, { id, name: 'Дома' });
const archive = (group: typeof CHEST | typeof OWN) =>
  makeCommand(COMMAND_KIND.ArchiveGroup, { id: TEST_ID.ArchivedGroup, ...group });
const unarchive = (group: typeof CHEST | typeof OWN) =>
  makeCommand(COMMAND_KIND.UnarchiveGroup, group);
const refusal = (reason: string) => ({ ok: false, refusal: reason });

describe('CreateGroup', () => {
  it('stands after every other group, those in the archive too', () => {
    const model = createMemoryModel();
    model.execute(create(), clock);
    expect(model.rows(GROUPS)).toMatchObject([{ id: TEST_ID.OwnGroup, name: 'Мои базовые' }]);
    expect(model.rows(PLACES)).toMatchObject([{ ...OWN, position: 12 }]);
    model.execute(archive(OWN), clock);
    const next = { id: testUuid(50), placeId: testUuid(51), name: 'Дома' };
    model.execute(makeCommand(COMMAND_KIND.CreateGroup, next), clock);
    expect(model.rows(PLACES)).toMatchObject([{ position: 12 }, { position: 13 }]);
  });

  it('refuses the id of a group there is', () => {
    expect(createMemoryModel(SEED).execute(create(), clock)).toEqual(refusal('group_exists'));
  });

  it('takes a name of the length the requirements give and refuses a longer or an empty one', () => {
    const isParsed = (name: string) => parseCommand(create(testUuid(50), name)).ok;
    expect(GROUP_NAME_MAX_LENGTH).toBe(24);
    expect(isParsed('а'.repeat(GROUP_NAME_MAX_LENGTH))).toBe(true);
    expect(isParsed('а'.repeat(GROUP_NAME_MAX_LENGTH + 1))).toBe(false);
    expect(isParsed('  ')).toBe(false);
  });
});

describe('RenameGroup', () => {
  it('gives another name and leaves the place', () => {
    const model = createMemoryModel(SEED);
    model.execute(rename(), clock);
    expect(model.rows(GROUPS)).toMatchObject([{ id: TEST_ID.OwnGroup, name: 'Дома' }]);
    expect(model.rows(PLACES)).toEqual([makeGroupPlace()]);
  });

  it('refuses a group there is not, and one in the archive', () => {
    expect(createMemoryModel().execute(rename(), clock)).toEqual(refusal('group_not_found'));
    const archived = createMemoryModel({ ...SEED, [ARCHIVED]: [makeArchivedGroup()] });
    expect(archived.execute(rename(), clock)).toEqual(refusal('group_archived'));
  });
});

describe('ArchiveGroup and UnarchiveGroup', () => {
  it.each([
    ['a muscle group', CHEST],
    ['an own group', OWN],
  ])(
    'of %s are each undone to the same rows and write nothing to its exercises',
    (_name, group) => {
      const model = createMemoryModel({ ...SEED, [TABLE_NAME.Exercises]: [makeExercise(group)] });
      const there = roundTrip(model, archive(group), clock);
      expect(there.result.ok && there.result.changes).toHaveLength(1);
      expect(there.undoResult?.ok).toBe(true);
      expect(there.after).toEqual(there.before);

      model.execute(archive(group), clock);
      const back = roundTrip(model, unarchive(group), clock);
      expect(back.result.ok && back.result.changes).toHaveLength(1);
      expect(back.undoResult?.ok).toBe(true);
      expect(back.after).toEqual(back.before);
      expect(model.rows(TABLE_NAME.Exercises)).toEqual([makeExercise(group)]);
    },
  );

  it('refuse a group there is not, one that is in the archive and one that is not', () => {
    const model = createMemoryModel();
    expect(model.execute(archive(OWN), clock)).toEqual(refusal('group_not_found'));
    expect(model.execute(unarchive(OWN), clock)).toEqual(refusal('group_not_found'));
    expect(model.execute(unarchive(CHEST), clock)).toEqual(refusal('group_not_archived'));
    model.execute(archive(CHEST), clock);
    expect(model.execute(archive(CHEST), clock)).toEqual(refusal('group_archived'));
  });

  it('name exactly one group', () => {
    const both = { ...CHEST, ownGroupId: TEST_ID.OwnGroup };
    const isParsed = (group: typeof both | typeof NO_GROUP) =>
      parseCommand(makeCommand(COMMAND_KIND.UnarchiveGroup, group)).ok;
    expect([isParsed(both), isParsed(NO_GROUP)]).toEqual([false, false]);
  });

  it('back is said with the name of the group', () => {
    const said = (group: typeof CHEST | typeof OWN) => {
      const message = describeCommand(unarchive(group), createMemoryModel(SEED));
      return message?.ok === true && formatMessage('ru', message.message);
    };
    expect(said(CHEST)).toBe('Вернули группу: Грудь');
    expect(said(OWN)).toBe('Вернули группу: Мои базовые');
  });
});

describe('OrderGroups', () => {
  const OTHER = testUuid(43);
  /** What stands after «Широчайшие» in every expected order. */
  const REST = 'shoulders biceps triceps forearms core quads hamstrings glutes calves'.split(' ');
  const placeId = (n: number) => testUuid(100 + n);
  const order = (keys: readonly GroupKey[], { ids = 15, from = 0 } = {}) =>
    makeCommand(COMMAND_KIND.OrderGroups, {
      order: keys.map(groupFieldsOf),
      placeIds: Array.from({ length: ids }, (_, n) => placeId(from + n)),
    });
  type Model = ReturnType<typeof createMemoryModel>;
  const keysIn = (model: Model) => knownGroups(model).map(({ key }) => key);

  it('the first writes a row for each group that moved; the second keeps their ids', () => {
    const model = createMemoryModel();
    const swapped = draggedBefore(MUSCLE_GROUPS, 'upper_back', 'chest');
    const first = model.execute(order(swapped), clock);
    expect(first).toMatchObject({ ok: true, changes: [{}, {}] });
    expect(first).not.toHaveProperty('inverse');
    expect(model.rows(PLACES)).toMatchObject([
      { id: placeId(0), userId: TEST_ID.User, ...NO_GROUP, muscleGroup: 'upper_back', position: 0 },
      { id: placeId(1), userId: TEST_ID.User, ...NO_GROUP, muscleGroup: 'chest', position: 1 },
    ]);
    expect(keysIn(model)).toEqual(['upper_back', 'chest', 'lats', ...REST]);
    model.execute(order(draggedBefore(swapped, 'lats', 'chest'), { from: 20 }), clock);
    expect(keysIn(model)).toEqual(['upper_back', 'lats', 'chest', ...REST]);
    expect(model.rows(PLACES)).toMatchObject([
      { id: placeId(0), muscleGroup: 'upper_back', position: 0 },
      { id: placeId(1), muscleGroup: 'chest', position: 2 },
      { id: placeId(20), muscleGroup: 'lats', position: 1 },
    ]);
  });

  it('own groups go among the muscle ones, and a new group still stands last', () => {
    const model = createMemoryModel(SEED);
    model.execute(order([TEST_ID.OwnGroup, ...MUSCLE_GROUPS]), clock);
    expect(keysIn(model)).toEqual([TEST_ID.OwnGroup, 'chest', 'upper_back', 'lats', ...REST]);
    expect(model.rows(PLACES)).toHaveLength(13);
    const next = { id: OTHER, placeId: testUuid(51), name: 'Дома' };
    model.execute(makeCommand(COMMAND_KIND.CreateGroup, next), clock);
    expect(model.rows(PLACES).at(-1)).toMatchObject({ ownGroupId: OTHER, position: 13 });
    expect(keysIn(model).at(-1)).toBe(OTHER);
  });

  it('a group in the archive comes back to its turn', () => {
    const model = createMemoryModel();
    model.execute(archive(CHEST), clock);
    const live = MUSCLE_GROUPS.filter((key) => key !== 'chest');
    model.execute(order(draggedBefore(live, 'lats', 'upper_back')), clock);
    model.execute(unarchive(CHEST), clock);
    expect(keysIn(model)).toEqual(['chest', 'lats', 'upper_back', ...REST]);
  });

  it('the present order writes nothing', () => {
    const model = createMemoryModel(SEED);
    expect(model.execute(order([...MUSCLE_GROUPS, TEST_ID.OwnGroup]), clock)).toEqual({
      ok: true,
      changes: [],
    });
  });

  it('refuses a group there is not, one in the archive, one twice and one left out', () => {
    const model = createMemoryModel({ ...SEED, [ARCHIVED]: [makeArchivedGroup()] });
    const of = (keys: readonly GroupKey[], ids?: number) =>
      model.execute(order(keys, { ids }), clock);
    expect(of([...MUSCLE_GROUPS, OTHER])).toEqual(refusal('group_not_found'));
    expect(of([TEST_ID.OwnGroup, ...MUSCLE_GROUPS])).toEqual(refusal('group_archived'));
    expect(of([...MUSCLE_GROUPS, 'chest'])).toEqual(refusal('group_named_twice'));
    expect(of(['calves', ...MUSCLE_GROUPS.slice(1)])).toEqual(refusal('group_named_twice'));
    expect(of(MUSCLE_GROUPS.slice(1))).toEqual(refusal('group_left_out'));
    expect(of([])).toEqual(refusal('group_left_out'));
    expect(of([...MUSCLE_GROUPS].reverse(), 1)).toEqual(refusal('place_id_missing'));
    expect(model.rows(PLACES)).toEqual([makeGroupPlace()]);
  });

  it('takes no id of a place twice and no unnamed group', () => {
    const isParsed = (payload: ReturnType<typeof order>['payload']) =>
      parseCommand(makeCommand(COMMAND_KIND.OrderGroups, payload)).ok;
    expect(isParsed({ order: [CHEST], placeIds: [placeId(1), placeId(2)] })).toBe(true);
    expect(isParsed({ order: [CHEST], placeIds: [placeId(1), placeId(1)] })).toBe(false);
    expect(isParsed({ order: [NO_GROUP], placeIds: [] })).toBe(false);
  });
});
