import { COMMAND_KIND, COMMAND_SOURCE, SERVER_REFUSAL } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { groupsInOrder, isLiveGroup, listOf, newSet } from '@tally/shared/exercise';
import {
  type GroupFields,
  groupFieldsOf,
  type GroupKey,
  NO_CATALOG_EDITS,
  NO_GROUP,
  TABLE_NAME,
} from '@tally/shared/model';
import { makeExerciseForm, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import catalogSource from '../seed/catalog.json';
import { catalogLoadSql } from '../seed/catalog-load';
import {
  deletedByStranger,
  refuseCommand,
  rowsOnPhone,
  rowsOnServer,
  syncAll,
  unclocked,
  undoDiscard,
  undoLast,
} from './compared-rows';
import { SchemaDb } from './harness';
import { applied, createPhone, type Phone, startApp } from './phone';

// The groups on the phone, on the server and between them, as phone-archive.test.ts has the exercises
// archived one by one; and the example of requirements 4.9 with both.

const GROUPS = [TABLE_NAME.OwnGroups, TABLE_NAME.GroupPlaces, TABLE_NAME.ArchivedGroups];
const ARCHIVE = [TABLE_NAME.ArchivedExercises, TABLE_NAME.ArchivedGroups];
const EDITS = [TABLE_NAME.ExerciseEdits, TABLE_NAME.ExerciseEditSets];
const ALL = [...GROUPS, TABLE_NAME.ArchivedExercises, ...EDITS, TABLE_NAME.Exercises];
const source = COMMAND_SOURCE.Ui;
const CHEST = groupFieldsOf('chest');
const OWN = groupFieldsOf(TEST_ID.OwnGroup);
const FLY = 'dumbbell-fly';
const WITHOUT_GROUP = { ...NO_GROUP, changesGroup: true };

describe('the groups', () => {
  let db: SchemaDb;
  let phone: Phone;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
    await db.adminScript(catalogLoadSql(catalogSource));
    let seconds = -1;
    phone = createPhone(db, () => new Date(testIsoAt((seconds += 1))));
  });
  afterEach(async () => db.close());

  type Dispatched = ReturnType<Phone['runtime']['dispatch']>;
  const idOf = (result: Dispatched): string => applied(result).command.commandId;
  const createGroup = (id: string = TEST_ID.OwnGroup, name = 'Мои базовые'): string =>
    idOf(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.CreateGroup,
        source,
        payload: ({ newId }) => ({ id, placeId: newId(), name }),
      }),
    );
  const archive = (group: GroupFields): string =>
    idOf(
      phone.runtime.dispatch(
        {
          kind: COMMAND_KIND.ArchiveGroup,
          source,
          payload: ({ newId }) => ({ id: newId(), ...group }),
        },
        { message: { key: MESSAGE_KEY.ToastGroupArchived } },
      ),
    );
  const unarchive = (group: GroupFields): string =>
    idOf(phone.runtime.dispatch({ kind: COMMAND_KIND.UnarchiveGroup, source, payload: group }));
  const createExercise = (name: string): string =>
    idOf(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.CreateExercise,
        source,
        payload: makeExerciseForm({ ...OWN, name }),
      }),
    );
  const archiveFly = (): string =>
    idOf(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.ArchiveCatalogExercise,
        source,
        payload: ({ newId }) => ({ id: newId(), exerciseSlug: FLY }),
      }),
    );
  const unarchiveFly = (): string =>
    idOf(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.UnarchiveCatalogExercise,
        source,
        payload: { exerciseSlug: FLY },
      }),
    );
  const resetFly = (): Dispatched =>
    phone.runtime.dispatch({
      kind: COMMAND_KIND.ResetCatalogExercise,
      source,
      payload: { exerciseSlug: FLY },
    });

  /** A completed drag: `key` now stands before `before`, or last. */
  const move = (key: GroupKey, before: GroupKey | null): string => {
    const others = liveKeys().filter((other) => other !== key);
    const at = before === null ? others.length : others.indexOf(before);
    const order = [...others.slice(0, at), key, ...others.slice(at)].map(groupFieldsOf);
    return idOf(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.OrderGroups,
        source,
        payload: ({ newId }) => ({ order, placeIds: shownGroups().map(newId) }),
      }),
    );
  };

  /** The phone's rows, once the server has the same. */
  const synced = async (tables = ALL) => {
    await syncAll(phone);
    const rows = rowsOnPhone(phone, tables);
    expect(await rowsOnServer(db, tables)).toEqual(rows);
    return rows;
  };
  const shownGroups = () => {
    const { ownGroups, groupPlaces, archivedGroups } = phone.store.getState();
    return groupsInOrder({
      own: Object.values(ownGroups),
      places: Object.values(groupPlaces),
      archived: Object.values(archivedGroups),
    });
  };

  const liveKeys = () =>
    shownGroups()
      .filter(isLiveGroup)
      .map(({ key }) => key);

  it.each([['Ад на брусьях'], ['Я сам']])(
    'one and an exercise in it, «%s», are made offline and sent',
    async (name) => {
      createGroup();
      createExercise(name);
      const rows = await synced();
      expect(rows).toHaveLength(3);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: TEST_ID.OwnGroup, name: 'Мои базовые' }),
          expect.objectContaining({ ...OWN, position: 12 }),
          expect.objectContaining({ ...OWN, name }),
        ]),
      );
      phone = startApp(phone);
      expect(rowsOnPhone(phone, ALL)).toEqual(rows);
      expect(shownGroups().at(-1)).toMatchObject({ ownName: 'Мои базовые', isArchived: false });
    },
  );

  it('are renamed and keep their places while others go to the archive and come back', async () => {
    createGroup();
    createGroup(testUuid(43), 'Дома');
    const order = shownGroups().map(({ key }) => key);
    expect(order.slice(-3)).toEqual(['calves', TEST_ID.OwnGroup, testUuid(43)]);
    archive(CHEST);
    archive(OWN);
    await synced();
    expect(shownGroups().map(({ key }) => key)).toEqual(order);
    unarchive(OWN);
    unarchive(CHEST);
    const payload = { id: TEST_ID.OwnGroup, name: 'Главные' };
    phone.runtime.dispatch({ kind: COMMAND_KIND.RenameGroup, source, payload });
    await synced();
    expect(shownGroups().map(({ key }) => key)).toEqual(order);
    expect(shownGroups().at(-2)).toEqual({
      key: TEST_ID.OwnGroup,
      ownName: 'Главные',
      isArchived: false,
    });
    expect(await rowsOnServer(db, ARCHIVE)).toEqual([]);
  });

  it('are put in another order offline, which the account and a restarted app have', async () => {
    createGroup();
    move(TEST_ID.OwnGroup, 'lats');
    archive(CHEST);
    move('calves', 'upper_back');
    const order = ['calves', 'upper_back', TEST_ID.OwnGroup, 'lats', 'shoulders', 'biceps'];
    expect(liveKeys().slice(0, 6)).toEqual(order);
    const rows = await synced(GROUPS);
    phone = startApp(phone);
    expect(rowsOnPhone(phone, GROUPS)).toEqual(rows);
    expect(liveKeys().slice(0, 6)).toEqual(order);
    // «Грудь» comes back to its turn, and a new group stands last.
    unarchive(CHEST);
    createGroup(testUuid(43), 'Дома');
    await synced(GROUPS);
    expect(liveKeys().slice(0, 3)).toEqual(['chest', 'calves', 'upper_back']);
    expect(liveKeys().slice(-2)).toEqual(['glutes', testUuid(43)]);
  });

  it('in the order they have are nothing to send', async () => {
    await syncAll(phone);
    move('chest', 'upper_back');
    expect(queuedCommands(phone.local)).toEqual([]);
    expect(rowsOnPhone(phone, GROUPS)).toEqual([]);
  });

  it.each([
    ['a muscle group', CHEST],
    ['an own group', OWN],
  ])('%s goes to the archive and back, each with «Отменить», sent or not', async (_name, group) => {
    createGroup();
    createExercise('Жим');
    const before = await synced();
    archive(group);
    expect(await synced([TABLE_NAME.ArchivedGroups])).toMatchObject([group]);
    undoLast(phone);
    expect(await synced()).toEqual(before);
    archive(group);
    undoLast(phone);
    expect(await synced()).toEqual(before);
    archive(group);
    const archived = await synced();
    unarchive(group);
    expect(await synced()).toEqual(before);
    undoLast(phone);
    expect(unclocked(await synced())).toEqual(unclocked(archived));
  });

  // Requirements 4.9: «Разводка» was archived, then «Грудь»; the first comes back without a group, and
  // «Грудь» comes back without it.
  it('the example of the requirements, each action on the phone and on the server', async () => {
    archiveFly();
    expect(await synced(ARCHIVE)).toMatchObject([{ exerciseSlug: FLY }]);
    archive(CHEST);
    expect(await synced(ARCHIVE)).toHaveLength(2);
    expect(await synced(EDITS)).toEqual([]);

    unarchiveFly();
    expect(await synced(ARCHIVE)).toMatchObject([CHEST]);
    expect(await synced(EDITS)).toMatchObject([
      { exerciseSlug: FLY, ...NO_CATALOG_EDITS, ...WITHOUT_GROUP },
    ]);

    // «Отменить»: in the archive again; its first row of edits stays, empty.
    undoLast(phone);
    expect(await synced(ARCHIVE)).toHaveLength(2);
    expect(await synced(EDITS)).toMatchObject([{ exerciseSlug: FLY, ...NO_CATALOG_EDITS }]);

    unarchiveFly();
    unarchive(CHEST);
    expect(await synced(ARCHIVE)).toEqual([]);
    expect(await synced(EDITS)).toMatchObject([WITHOUT_GROUP]);
  });

  // Requirements 4.7.
  it('a reset while the group of the catalog is in the archive, and again once it is back', async () => {
    const save = {
      ...NO_CATALOG_EDITS,
      ...WITHOUT_GROUP,
      id: testUuid(180),
      exerciseSlug: FLY,
      note: 'Лёжа',
      sets: [{ ...newSet(testUuid(190)), reps: 12 }],
    };
    const kind = COMMAND_KIND.SaveCatalogExercise;
    applied(phone.runtime.dispatch({ kind, source, payload: save }));
    archive(CHEST);
    const edited = await synced(EDITS);
    applied(resetFly());
    expect(await synced(EDITS)).toMatchObject([{ ...NO_CATALOG_EDITS, ...WITHOUT_GROUP }]);
    undoLast(phone);
    expect(unclocked(await synced(EDITS))).toEqual(unclocked(edited));
    applied(resetFly());
    expect(resetFly()).toMatchObject({ ok: false, refusal: 'nothing_edited' });
    unarchive(CHEST);
    applied(resetFly());
    expect(await synced(EDITS)).toMatchObject([NO_CATALOG_EDITS]);
  });

  describe('a refused change', () => {
    /** The server refuses `id`; «Убрать», what `after` it says, and «Отменить» of it. */
    const discard = async (id: string, after: () => void) => {
      await refuseCommand(db, phone, id);
      const before = snapshotLocalDb(phone.local);
      const queued = queuedCommands(phone.local);
      expect(queued).toEqual([[id, SERVER_REFUSAL.InvalidPayload]]);
      await phone.runtime.refusal.discard();
      after();
      expect(queuedCommands(phone.local)).toEqual([]);
      undoDiscard(phone);
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      expect(queuedCommands(phone.local)).toEqual(queued);
    };

    it('the creation goes with «Убрать» and comes back with «Отменить»', async () => {
      await syncAll(phone);
      await discard(createGroup(), () => {
        expect(rowsOnPhone(phone, GROUPS)).toEqual([]);
      });
    });

    it('the archive goes with «Убрать», and so does the return', async () => {
      await syncAll(phone);
      await discard(archive(CHEST), () => {
        expect(rowsOnPhone(phone, GROUPS)).toEqual([]);
      });
      await phone.runtime.refusal.discard();
      archive(CHEST);
      const archived = await synced(GROUPS);
      await discard(unarchive(CHEST), () => {
        expect(rowsOnPhone(phone, GROUPS)).toEqual(archived);
      });
    });

    it('a new order goes with «Убрать», and the one before it is back', async () => {
      move('calves', 'chest');
      const before = await synced(GROUPS);
      await discard(move('biceps', 'chest'), () => {
        expect(rowsOnPhone(phone, GROUPS)).toEqual(before);
        expect(liveKeys().slice(0, 3)).toEqual(['calves', 'chest', 'upper_back']);
      });
    });

    it('an order made after a refused one stays with the places it wrote', async () => {
      await syncAll(phone);
      const refused = move('calves', 'chest');
      const later = move('upper_back', 'chest');
      expect(liveKeys().slice(0, 4)).toEqual(['calves', 'upper_back', 'chest', 'lats']);
      await refuseCommand(db, phone, refused);
      await phone.runtime.refusal.discard();
      expect(queuedCommands(phone.local)).toEqual([[later, null]]);
      // Only its own two rows are left: «Икры» are where they were.
      expect(liveKeys().slice(0, 4)).toEqual(['upper_back', 'chest', 'lats', 'shoulders']);
      expect(liveKeys().at(-1)).toBe('calves');
      await synced(GROUPS);
    });

    it('an order with a group that is no more is refused too, and goes with «Убрать»', async () => {
      await syncAll(phone);
      const group = createGroup();
      const order = move(TEST_ID.OwnGroup, 'chest');
      await refuseCommand(db, phone, group);
      await phone.runtime.refusal.discard();
      expect(liveKeys().slice(0, 2)).toEqual(['chest', 'upper_back']);
      expect(await phone.runtime.syncOnce()).toMatchObject({ cls: 'rule_refusal' });
      expect(queuedCommands(phone.local)).toEqual([[order, SERVER_REFUSAL.InvalidPayload]]);
      await phone.runtime.refusal.discard();
      expect(rowsOnPhone(phone, GROUPS)).toEqual([]);
      createGroup(testUuid(43), 'Дома');
      await synced(GROUPS);
      expect(liveKeys().at(-1)).toBe(testUuid(43));
    });

    it('an exercise of a group that is no more is without a group; the server refuses it too', async () => {
      await syncAll(phone);
      const group = createGroup();
      const exercise = createExercise('Жим');
      await refuseCommand(db, phone, group);
      await phone.runtime.refusal.discard();
      const [row] = Object.values(phone.store.getState().exercises);
      expect(row).toMatchObject({ name: 'Жим', ...OWN });
      expect(row && listOf(shownGroups(), row).key).toBe('none');
      expect(await phone.runtime.syncOnce()).toMatchObject({ cls: 'rule_refusal' });
      expect(queuedCommands(phone.local)).toEqual([[exercise, SERVER_REFUSAL.InvalidPayload]]);
      expect(await rowsOnServer(db, ALL)).toEqual([]);
    });
  });

  it('of an account are not changed by a command of another one', async () => {
    createGroup();
    archive(OWN);
    const rows = await synced(GROUPS);
    const [archived] = await rowsOnServer(db, [TABLE_NAME.ArchivedGroups]);
    const aimed = [{ table: TABLE_NAME.ArchivedGroups, id: String(archived?.id) }];
    const refusals = await deletedByStranger(db, COMMAND_KIND.UnarchiveGroup, aimed);
    expect(refusals).toEqual([SERVER_REFUSAL.InvalidPayload]);
    expect(await rowsOnServer(db, GROUPS)).toEqual(rows);
  });
});
