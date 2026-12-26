import catalogSource from '@tally/shared/catalog.json';
import { COMMAND_KIND, COMMAND_SOURCE, SERVER_REFUSAL } from '@tally/shared/commands';
import { newSet, weightIn } from '@tally/shared/exercise';
import { NO_CATALOG_EDITS, TABLE_NAME } from '@tally/shared/model';
import { makeArchivedExercise, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import { catalogLoadSql } from '../seed/catalog-load';
import {
  deletedByStranger,
  refuseCommand,
  rowsOnPhone,
  rowsOnServer,
  syncAll,
  undoDiscard,
  undoLast,
} from './compared-rows';
import { SchemaDb, SQLSTATE, sqlStateOf, tableOf } from './harness';
import { applied, createPhone, type Phone, startApp } from './phone';

// The catalog exercises in the archive on the phone, on the server and between them, as
// phone-exercises.test.ts has the own ones; and what their table refuses.

const TABLES = [TABLE_NAME.ArchivedExercises];
const EDITS = [TABLE_NAME.ExerciseEdits, TABLE_NAME.ExerciseEditSets];
const source = COMMAND_SOURCE.Ui;
const ARCHIVED = testUuid(195);
const EDITED = {
  ...NO_CATALOG_EDITS,
  id: testUuid(180),
  exerciseSlug: 'deadlift',
  name: 'Тяга с пола',
  note: 'Лямки',
  sets: [{ ...newSet(testUuid(190)), ...weightIn(100, 'kg'), reps: 5 }],
};

describe('a catalog exercise in the archive', () => {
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

  const archive = (id = ARCHIVED): string =>
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.ArchiveCatalogExercise,
        source,
        payload: { id, exerciseSlug: 'deadlift' },
      }),
    ).command.commandId;
  const save = (edits: typeof EDITED): void => {
    const kind = COMMAND_KIND.SaveCatalogExercise;
    applied(phone.runtime.dispatch({ kind, source, payload: edits }));
  };
  const sync = () => syncAll(phone);
  const onPhone = () => rowsOnPhone(phone, TABLES);
  const onServer = () => rowsOnServer(db, TABLES);

  it('is there on both sides, with no row of edits, and after a restart', async () => {
    archive();
    const { archivedExercises } = phone.store.getState();
    expect(archivedExercises).toMatchObject({ [ARCHIVED]: { exerciseSlug: 'deadlift' } });
    phone = startApp(phone);
    expect(phone.store.getState().archivedExercises).toEqual(archivedExercises);
    await sync();
    expect(onPhone()).toMatchObject([{ id: ARCHIVED, exerciseSlug: 'deadlift' }]);
    expect(await onServer()).toEqual(onPhone());
    expect(await rowsOnServer(db, EDITS)).toEqual([]);
  });

  it('comes out with «Отменить», before and after it was sent', async () => {
    archive();
    undoLast(phone);
    await sync();
    expect([onPhone(), await onServer()]).toEqual([[], []]);
    archive(testUuid(196));
    await sync();
    expect(await onServer()).toHaveLength(1);
    undoLast(phone);
    await sync();
    expect([onPhone(), await onServer()]).toEqual([[], []]);
    expect(phone.store.getState().archivedExercises).toEqual({});
  });

  it('keeps its edits, and stays when another exercise is saved', async () => {
    save(EDITED);
    const edits = rowsOnPhone(phone, EDITS);
    archive();
    expect(rowsOnPhone(phone, EDITS)).toEqual(edits);
    save({ ...EDITED, id: testUuid(181), exerciseSlug: 'plank', sets: [] });
    await sync();
    expect(await rowsOnServer(db, EDITS)).toEqual(rowsOnPhone(phone, EDITS));
    expect(await rowsOnServer(db, EDITS)).toEqual(expect.arrayContaining([...edits]));
    expect(onPhone()).toHaveLength(1);
    expect(await onServer()).toEqual(onPhone());
  });

  it('refused: «Убрать» takes it out, «Отменить» puts it back', async () => {
    await sync();
    const id = archive();
    await refuseCommand(db, phone, id);
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual([]);
    expect(queuedCommands(phone.local)).toEqual([]);
    undoDiscard(phone);
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    expect(queuedCommands(phone.local)).toEqual([[id, SERVER_REFUSAL.InvalidPayload]]);
  });

  it('of an account is not taken out by a command of another one', async () => {
    archive();
    await sync();
    const aimed = [{ table: TABLE_NAME.ArchivedExercises, id: ARCHIVED }];
    const kind = COMMAND_KIND.UnarchiveCatalogExercise;
    expect(await deletedByStranger(db, kind, aimed)).toEqual([SERVER_REFUSAL.InvalidPayload]);
    expect(await onServer()).toEqual(onPhone());
    expect(await onServer()).toHaveLength(1);
  });

  it('has one row per account, of an exercise the catalog has', async () => {
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.OtherUser]);
    const write = (row: Parameters<typeof makeArchivedExercise>[0]): Promise<string> =>
      db
        .insert(tableOf(TABLE_NAME.ArchivedExercises), {
          ...makeArchivedExercise({ exerciseSlug: 'deadlift', ...row }),
          clientTs: testIsoAt(0),
          updatedAt: testIsoAt(0),
        })
        .then(() => 'written', sqlStateOf);
    expect(await write({ exerciseSlug: 'flying' })).toBe(SQLSTATE.ForeignKeyViolation);
    expect(await write({})).toBe('written');
    expect(await write({ id: testUuid(196) })).toBe(SQLSTATE.UniqueViolation);
    expect(await write({ id: testUuid(197), userId: TEST_ID.OtherUser })).toBe('written');
  });
});
