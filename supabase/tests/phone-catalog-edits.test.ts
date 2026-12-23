import { COMMAND_KIND, COMMAND_SOURCE, type PayloadOf } from '@tally/shared/commands';
import { newSet, weightIn } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  CATALOG_TABLE,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  EXERCISE_SETS_MAX,
  NO_CATALOG_EDITS,
  REPS_MAX,
  TABLE_NAME,
} from '@tally/shared/model';
import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readOutboxEntries } from '../../apps/mobile/src/lib/db/outbox';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import catalogSource from '../seed/catalog.json';
import { catalogLoadSql } from '../seed/catalog-load';
import { refuseCommand, rowsOnPhone, rowsOnServer, syncAll, undoDiscard } from './compared-rows';
import { SchemaDb } from './harness';
import { createPhone, type Phone, startApp } from './phone';

// The edits of a catalog exercise with their sets on the phone, on the server and between them, as
// phone-exercises.test.ts has the own ones; the catalog of both is the one the app ships.

type Edits = PayloadOf<typeof COMMAND_KIND.SaveCatalogExercise>;
const TABLES = [TABLE_NAME.ExerciseEdits, TABLE_NAME.ExerciseEditSets];
const { SaveCatalogExercise, ResetCatalogExercise } = COMMAND_KIND;
const source = COMMAND_SOURCE.Ui;

const [EDITS, A, B, C] = [testUuid(160), testUuid(170), testUuid(171), testUuid(172)] as const;
const set = (id: string, kg: number) => ({ ...newSet(id), ...weightIn(kg, 'kg'), reps: 5 });
const EDITED: Edits = {
  ...NO_CATALOG_EDITS,
  id: EDITS,
  exerciseSlug: 'deadlift',
  name: 'Тяга с пола',
  changesMuscleGroup: true,
  equipment: 'dumbbell',
  changesEquipment: true,
  restSec: 0,
  sets: [set(A, 100), { ...set(B, 102.5), isCustomized: true }],
};
/** The form saved again: the name of the catalog, the first set gone, a new one last. */
const AGAIN: Edits = { ...EDITED, name: null, note: 'Лямки', sets: [set(B, 105), set(C, 60)] };

describe('the edits of a catalog exercise', () => {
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

  const applied = (result: ReturnType<Phone['runtime']['dispatch']>): string => {
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
    return result.command.commandId;
  };
  const save = (payload: Edits): string =>
    applied(phone.runtime.dispatch({ kind: SaveCatalogExercise, source, payload }));
  const reset = (): string => {
    const payload = { exerciseSlug: 'deadlift' };
    return applied(phone.runtime.dispatch({ kind: ResetCatalogExercise, source, payload }));
  };
  /** «Отменить» of the reset. */
  const undoReset = (): void => {
    const { current } = phone.toasts.getState();
    if (current?.kind !== 'undo') throw new Error('no «Отменить»');
    for (const inverse of current.inverses) applied(phone.runtime.dispatch({ ...inverse, source }));
  };
  const sync = () => syncAll(phone);
  const onPhone = () => rowsOnPhone(phone, TABLES);
  const onServer = () => rowsOnServer(db, TABLES);
  /** Every table of the catalog, on both sides. */
  const catalogs = async () => {
    const both: unknown[] = [];
    for (const table of Object.values(CATALOG_TABLE)) {
      both.push(phone.local.all(`SELECT * FROM ${table} ORDER BY 1, 2, 3`));
      both.push(await db.admin(`select * from public.${table} order by 1, 2, 3`));
    }
    return both;
  };

  it('made and saved without a network are on the server what they are on the phone', async () => {
    const before = await catalogs();
    save(EDITED);
    save(AGAIN);
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(await onServer()).toMatchObject([
      {
        id: EDITS,
        exerciseSlug: 'deadlift',
        name: null,
        type: null,
        muscleGroup: null,
        changesMuscleGroup: true,
        equipment: 'dumbbell',
        restSec: 0,
        note: 'Лямки',
      },
      { id: B, editsId: EDITS, position: 0, weight: 105, weightUnit: 'kg' },
      { id: C, position: 1, weight: 60 },
    ]);
    expect(await catalogs()).toEqual(before);
  });

  it('that are none make no row and no command to send', async () => {
    save({ ...NO_CATALOG_EDITS, id: EDITS, exerciseSlug: 'deadlift', sets: [] });
    expect(queuedCommands(phone.local)).toEqual([]);
    expect(phone.store.getState().sync.pending).toBe(0);
    await sync();
    expect(onPhone()).toEqual([]);
    expect(await onServer()).toEqual([]);
    expect(await db.admin('select command_id from public.command_log')).toEqual([]);
  });

  it('are the same after the app was killed and started again', async () => {
    save(EDITED);
    const { exerciseEdits, exerciseEditSets, exerciseEditSetIds } = phone.store.getState();
    const rows = onPhone();
    phone = startApp(phone);
    expect(phone.store.getState()).toMatchObject({
      exerciseEdits,
      exerciseEditSets,
      exerciseEditSetIds,
    });
    expect(exerciseEditSetIds).toEqual({ [EDITS]: [A, B] });
    expect(onPhone()).toEqual(rows);
    await sync();
    expect(await onServer()).toEqual(rows);
  });

  it('reset leave the row and no set; «Отменить» gives the same rows', async () => {
    save(EDITED);
    await sync();
    const unclocked = () => onPhone().map((row) => ({ ...row, clientTs: null }));
    const before = unclocked();
    reset();
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(onPhone()).toMatchObject([{ ...NO_CATALOG_EDITS, id: EDITS }]);
    undoReset();
    await sync();
    expect(unclocked()).toEqual(before);
    expect(await onServer()).toEqual(onPhone());
  });

  it('refused when made: «Убрать» takes them away, «Отменить» puts all of them back', async () => {
    await sync();
    await refuseCommand(db, phone, save(EDITED));
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual([]);
    expect(phone.store.getState()).toMatchObject({ exerciseEdits: {}, exerciseEditSets: {} });
    undoDiscard(phone);
    expect(snapshotLocalDb(phone.local)).toEqual(before);
  });

  it('made anew after «Убрать» stay: its «Отменить» would give the exercise a second row', async () => {
    await sync();
    await refuseCommand(db, phone, save(EDITED));
    await phone.runtime.refusal.discard();
    const { current } = phone.toasts.getState();
    const other = testUuid(161);
    save({ ...AGAIN, id: other });
    const before = snapshotLocalDb(phone.local);
    phone.toasts.setState({ current });
    undoDiscard(phone);
    expect(phone.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastUndoFailed },
    });
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(await onServer()).toMatchObject([{ id: other, note: 'Лямки' }, { id: B }, { id: C }]);
  });

  it('refused when saved again: «Убрать» gives the account’s, «Отменить» the saved ones', async () => {
    save(EDITED);
    await sync();
    const account = onPhone();
    await refuseCommand(db, phone, save(AGAIN));
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual(account);
    undoDiscard(phone);
    expect(snapshotLocalDb(phone.local)).toEqual(before);
  });

  it('refused when reset: «Убрать» brings them back, «Отменить» resets them again', async () => {
    save(EDITED);
    await sync();
    const account = onPhone();
    await refuseCommand(db, phone, reset());
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual(account);
    expect(await onServer()).toEqual(account);
    undoDiscard(phone);
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    expect(onPhone()).toMatchObject([{ ...NO_CATALOG_EDITS, id: EDITS }]);
  });

  it('of an exercise the server’s catalog has not are refused by the server', async () => {
    await sync();
    await db.admin(`delete from public.${CATALOG_TABLE.Names} where exercise_slug = 'deadlift'`);
    await db.admin(`delete from public.${CATALOG_TABLE.Synonyms} where exercise_slug = 'deadlift'`);
    await db.admin(`delete from public.${CATALOG_TABLE.Exercises} where slug = 'deadlift'`);
    const id = save(EDITED);
    await phone.runtime.syncOnce();
    expect(queuedCommands(phone.local)).toEqual([[id, 'invalid_payload']]);
    expect(await onServer()).toEqual([]);
  });

  it('of the most sets and the longest texts fit into one command', async () => {
    const largest = (first: number): Edits => ({
      ...EDITED,
      name: '💪'.repeat(EXERCISE_NAME_MAX_LENGTH),
      note: `а${'\u0001'.repeat(EXERCISE_NOTE_MAX_LENGTH - 1)}`,
      sets: Array.from({ length: EXERCISE_SETS_MAX }, (_, n) => ({
        ...set(testUuid(first + n), 999.99),
        reps: REPS_MAX,
      })),
    });
    save(largest(400));
    save(largest(600));
    // The longest one: the undo of a reset says every set again.
    reset();
    undoReset();
    const sizes = await db.admin(
      `select pg_catalog.octet_length(e::jsonb::text) < public.cmd_max_envelope_bytes() as fits
       from unnest($1::text[]) as e`,
      [readOutboxEntries(phone.local).map(({ envelope }) => envelope)],
    );
    expect(sizes).toEqual(Array.from({ length: 4 }, () => ({ fits: true })));
    await sync();
    expect(await onServer()).toEqual(onPhone());
  });
});
