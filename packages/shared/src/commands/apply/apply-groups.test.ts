import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { GROUP_NAME_MAX_LENGTH } from '../../model/exercise-constants';
import { NO_GROUP } from '../../model/group';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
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
