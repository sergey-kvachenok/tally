import {
  COMMAND_KIND,
  COMMAND_SOURCE,
  REFUSAL_REASON,
  SERVER_REFUSAL,
} from '@tally/shared/commands';
import {
  distanceIn,
  newSet,
  NO_EQUIPMENT,
  openedSets,
  recordedForm,
  savedSets,
  weightIn,
} from '@tally/shared/exercise';
import {
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  EXERCISE_SETS_MAX,
  type PlannedSet,
  REPS_MAX,
  TABLE_NAME,
} from '@tally/shared/model';
import {
  makeExerciseForm,
  makeSettings,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openStored, savedDraft } from '../../apps/mobile/src/features/exercise/lib/exercise-draft';
import { readOutboxEntries } from '../../apps/mobile/src/lib/db/outbox';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import {
  refuseCommand,
  rowsOnPhone,
  rowsOnServer,
  syncAll,
  undoDiscard,
  undoLast,
  deletedByStranger,
} from './compared-rows';
import { type Row, SchemaDb } from './harness';
import { applied, createPhone, type Phone, startApp } from './phone';

// An own exercise with its sets on the phone, on the server and between them: the phone is the
// production runtime (phone.ts), the server the replayed migrations. A create and a save are the
// commands whose rows are made and deleted, so they show what an update of one row cannot.

type Form = ReturnType<typeof makeExerciseForm>;
type Kind = typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise;
const TABLES = [TABLE_NAME.Exercises, TABLE_NAME.ExerciseSets];
const { CreateExercise, SaveExercise } = COMMAND_KIND;

const [A, B, C] = [testUuid(170), testUuid(171), testUuid(172)] as const;
const set = (id: string, kg: number, reps: number): PlannedSet => ({
  ...newSet(id),
  ...weightIn(kg, 'kg'),
  reps,
});
const CREATED = makeExerciseForm({
  muscleGroup: 'chest',
  ownEquipment: 'Смит',
  usesOwnEquipment: true,
  weightUnit: 'kg',
  ownWeightStep: 7.5,
  usesOwnWeightStep: true,
  weightStepUnit: 'kg',
  restSec: 0,
  sets: [set(A, 100, 5), { ...set(B, 102.5, 3), isCustomized: true }],
});
/** The form saved: another name, the first set gone, the second first, a new one after it. */
const SAVED: Form = { ...CREATED, name: 'Жим лёжа', sets: [set(B, 105, 3), set(C, 60, 12)] };

/** The rows as the user knows them: an «Отменить» writes them with a later clock. */
const unclocked = (rows: readonly Row[]) => rows.map((row) => ({ ...row, clientTs: null }));

describe('an own exercise', () => {
  let db: SchemaDb;
  let phone: Phone;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
    let seconds = -1;
    phone = createPhone(db, () => new Date(testIsoAt((seconds += 1))));
  });
  afterEach(async () => db.close());

  const write = (kind: Kind, payload: Form): string =>
    applied(phone.runtime.dispatch({ kind, source: COMMAND_SOURCE.Ui, payload })).command.commandId;
  const remove = (id = CREATED.id): string =>
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.DeleteExercise,
        source: COMMAND_SOURCE.Ui,
        payload: { id },
      }),
    ).command.commandId;
  const sync = () => syncAll(phone);
  const onPhone = () => rowsOnPhone(phone, TABLES);
  const onServer = () => rowsOnServer(db, TABLES);
  const refuse = async (kind: Kind, form: Form): Promise<string> => {
    const id = write(kind, form);
    await refuseCommand(db, phone, id);
    return id;
  };
  const undo = () => {
    undoDiscard(phone);
  };

  it('made and saved without a network is on the server what it is on the phone', async () => {
    write(CreateExercise, CREATED);
    write(SaveExercise, SAVED);
    await sync();
    const rows = await onServer();
    expect(rows).toEqual(onPhone());
    expect(rows).toMatchObject([
      { name: 'Жим лёжа', usesOwnEquipment: true, ownWeightStep: 7.5, restSec: 0 },
      { id: B, position: 0, weight: 105, weightUnit: 'kg', reps: 3 },
      { id: C, position: 1, weight: 60, reps: 12 },
    ]);
  });

  it('of cardio, made and saved with other fields, is on the server what it is on the phone', async () => {
    const run = makeExerciseForm({
      name: 'Бег в парке',
      type: 'cardio',
      recordsDistance: true,
      recordsTime: true,
      distanceUnit: 'mi',
      timerMode: 'until_stopped',
      sets: [
        { ...newSet(A), ...distanceIn(3.1, 'mi'), timeSec: 1500 },
        { ...newSet(B), ...distanceIn(0, 'km') },
      ],
    });
    write(CreateExercise, run);
    await sync();
    const made = [
      {
        name: 'Бег в парке',
        type: 'cardio',
        muscleGroup: null,
        recordsDistance: true,
        recordsTime: true,
        recordsReps: false,
        distanceUnit: 'mi',
        timerMode: 'until_stopped',
      },
      { id: A, distance: 3.1, distanceUnit: 'mi', timeSec: 1500, reps: null },
      { id: B, distance: 0, distanceUnit: 'km', timeSec: null },
    ];
    expect(await onServer()).toEqual(onPhone());
    expect(await onServer()).toMatchObject(made);
    phone = startApp(phone);
    const { exercises, exerciseSets, exerciseSetIds } = phone.store.getState();
    const restored = exercises[run.id];
    const sets = (exerciseSetIds[run.id] ?? []).flatMap((id) => exerciseSets[id] ?? []);
    expect([restored, ...sets]).toMatchObject(made);
    if (restored === undefined) throw new Error('no exercise after the restart');
    const form = openStored(restored, sets, makeSettings());
    write(
      SaveExercise,
      savedDraft(form, { ...form.draft, recordsDistance: false, recordsReps: true }),
    );
    await sync();
    const rows = await onServer();
    expect(rows).toEqual(onPhone());
    expect(rows).toMatchObject([
      { recordsDistance: false, recordsTime: true, recordsReps: true, distanceUnit: null },
      { id: A, distance: null, distanceUnit: null, timeSec: 1500 },
      { id: B, distance: null, distanceUnit: null, timeSec: null },
    ]);
  });

  it('is the same after the app was killed and started again', async () => {
    write(CreateExercise, CREATED);
    const { exercises, exerciseSets, exerciseSetIds } = phone.store.getState();
    const rows = onPhone();
    expect(rows).toHaveLength(3);
    phone = startApp(phone);
    expect(phone.store.getState()).toMatchObject({ exercises, exerciseSets, exerciseSetIds });
    expect(exerciseSetIds).toEqual({ [CREATED.id]: [A, B] });
    expect(onPhone()).toEqual(rows);
    await sync();
    expect(await onServer()).toEqual(rows);
  });

  it('refused when made: «Убрать» takes it away, «Отменить» puts all of it back', async () => {
    await sync();
    const id = await refuse(CreateExercise, CREATED);
    const before = snapshotLocalDb(phone.local);
    const shown = phone.store.getState().exercises;
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual([]);
    expect(phone.store.getState()).toMatchObject({ exercises: {}, exerciseSets: {} });
    expect(queuedCommands(phone.local)).toEqual([]);
    undo();
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    expect(phone.store.getState().exercises).toEqual(shown);
    expect(queuedCommands(phone.local)).toEqual([[id, REFUSAL_REASON.InvalidPayload]]);
  });

  it('refused when saved: «Убрать» gives the account’s rows, «Отменить» the saved ones', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const account = onPhone();
    await refuse(SaveExercise, SAVED);
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual(account);
    expect(await onServer()).toEqual(account);
    undo();
    expect(snapshotLocalDb(phone.local)).toEqual(before);
  });

  it('refused when made and saved since: «Убрать» leaves the saved form, on both sides', async () => {
    await sync();
    await refuse(CreateExercise, CREATED);
    write(SaveExercise, SAVED);
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    undo();
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    await phone.runtime.refusal.discard();
    await sync();
    const rows = onPhone();
    expect(rows).toMatchObject([{ name: 'Жим лёжа' }, { id: B, reps: 3 }, { id: C, reps: 12 }]);
    expect(await onServer()).toEqual(rows);
  });

  it('a set «Убрать» brought back under another type does not keep the form from being saved', async () => {
    write(CreateExercise, CREATED);
    await sync();
    await refuse(SaveExercise, { ...CREATED, sets: CREATED.sets.slice(0, 1) });
    const timed = recordedForm({
      ...CREATED,
      ...NO_EQUIPMENT,
      type: 'time',
      sets: [{ ...newSet(A), timeSec: 60 }],
    });
    write(SaveExercise, timed);
    await phone.runtime.refusal.discard();
    await sync();
    const { exerciseSets, exerciseSetIds, settings } = phone.store.getState();
    const stored = (exerciseSetIds[CREATED.id] ?? []).flatMap((id) => exerciseSets[id] ?? []);
    // The set the refused save had deleted, with its weight, in an exercise that records a time.
    expect(stored).toMatchObject([
      { id: A, timeSec: 60 },
      { id: B, weight: 102.5, reps: 3 },
    ]);
    const given = [timed, stored, settings ?? makeSettings()] as const;
    const form = { ...timed, sets: openedSets(...given) };
    write(SaveExercise, { ...timed, sets: [...savedSets(...given, form)] });
    await sync();
    const rows = onPhone();
    expect(rows).toMatchObject([
      { type: 'time' },
      { id: A, timeSec: 60 },
      { id: B, weight: null, weightUnit: null, reps: null, timeSec: null },
    ]);
    expect(await onServer()).toEqual(rows);
  });

  it('deleted is gone on both sides with its sets, and «Отменить» gives the same rows', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const before = unclocked(onPhone());
    remove();
    expect(onPhone()).toEqual([]);
    expect(phone.store.getState()).toMatchObject({
      exercises: {},
      exerciseSets: {},
      exerciseSetIds: {},
    });
    await sync();
    expect(await onServer()).toEqual([]);
    undoLast(phone);
    await sync();
    expect(unclocked(onPhone())).toEqual(before);
    expect(before).toMatchObject([
      { name: CREATED.name, ownEquipment: 'Смит', ownWeightStep: 7.5, restSec: 0 },
      { id: A, position: 0, weight: 100, reps: 5, isCustomized: false },
      { id: B, position: 1, weight: 102.5, reps: 3, isCustomized: true },
    ]);
    expect(await onServer()).toEqual(onPhone());
  });

  it('made and deleted without a network is on neither side; with «Отменить» it is on both', async () => {
    write(CreateExercise, CREATED);
    remove();
    undoLast(phone);
    const rows = onPhone();
    expect(rows).toHaveLength(3);
    phone = startApp(phone);
    expect(onPhone()).toEqual(rows);
    await sync();
    expect(await onServer()).toEqual(rows);
    write(CreateExercise, { ...CREATED, id: testUuid(161), sets: [set(C, 60, 5)] });
    remove(testUuid(161));
    remove();
    await sync();
    expect(onPhone()).toEqual([]);
    expect(await onServer()).toEqual([]);
  });

  it('refused when deleted: «Убрать» brings it back, «Отменить» deletes it again', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const account = onPhone();
    await refuseCommand(db, phone, remove());
    const before = snapshotLocalDb(phone.local);
    await phone.runtime.refusal.discard();
    expect(onPhone()).toEqual(account);
    expect(await onServer()).toEqual(account);
    undo();
    expect(snapshotLocalDb(phone.local)).toEqual(before);
    expect(onPhone()).toEqual([]);
  });

  it('refused when deleted and put back since: «Убрать» leaves one of it, on both sides', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const id = remove();
    const { current } = phone.toasts.getState();
    await refuseCommand(db, phone, id);
    phone.toasts.setState({ current });
    undoLast(phone);
    await phone.runtime.refusal.discard();
    await sync();
    expect(onPhone()).toMatchObject([{ name: CREATED.name }, { id: A }, { id: B }]);
    expect(await onServer()).toEqual(onPhone());
  });

  // The refused save had deleted the second set, so the delete after it does not name that set.
  it.each([
    ['', false, []],
    [' and put back', true, [{ name: 'Жим лёжа' }, { id: A }]],
  ])(
    'refused when saved and deleted%s since: «Убрать» brings no set the server deletes',
    async (_name, isPutBack, left) => {
      write(CreateExercise, CREATED);
      await sync();
      const id = write(SaveExercise, { ...SAVED, sets: [set(A, 100, 5)] });
      remove();
      const { current } = phone.toasts.getState();
      await refuseCommand(db, phone, id);
      phone.toasts.setState({ current });
      if (isPutBack) undoLast(phone);
      const before = snapshotLocalDb(phone.local);
      await phone.runtime.refusal.discard();
      const discarded = onPhone();
      expect(discarded).toMatchObject(left);
      undo();
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      await phone.runtime.refusal.discard();
      expect(onPhone()).toEqual(discarded);
      await sync();
      expect(onPhone()).toEqual(discarded);
      expect(await onServer()).toEqual(discarded);
    },
  );

  it('refused when saved and deleted since: after the «Отменить» of «Убрать», «Повторить» ends the same', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const id = write(SaveExercise, { ...SAVED, sets: [set(A, 100, 5)] });
    remove();
    await refuseCommand(db, phone, id);
    await phone.runtime.refusal.discard();
    undo();
    phone.runtime.refusal.retry();
    await sync();
    expect([onPhone(), await onServer()]).toEqual([[], []]);
  });

  it('of an account is not deleted by a command of another one', async () => {
    write(CreateExercise, CREATED);
    await sync();
    const before = await onServer();
    expect(before).toHaveLength(3);
    const aimed = [
      { table: TABLE_NAME.ExerciseSets, id: A },
      { table: TABLE_NAME.Exercises, id: CREATED.id },
    ];
    expect(await deletedByStranger(db, COMMAND_KIND.DeleteExercise, aimed)).toEqual([
      SERVER_REFUSAL.InvalidPayload,
      SERVER_REFUSAL.InvalidPayload,
    ]);
    expect(await onServer()).toEqual(before);
  });

  it('saved under another name after the app’s unit changed keeps its weights and its step', async () => {
    const form = { ...CREATED, weightUnit: null, sets: [set(A, 1, 5), set(B, 101, 3)] };
    write(CreateExercise, form);
    const before = onPhone();
    phone.runtime.dispatch({
      kind: COMMAND_KIND.UpdateSettings,
      source: COMMAND_SOURCE.Ui,
      payload: { weightUnit: 'lb' },
    });
    const { exerciseSets, settings } = phone.store.getState();
    const stored = [A, B].flatMap((id) => exerciseSets[id] ?? []);
    expect(settings?.weightUnit).toBe('lb');
    const given = [form, stored, settings ?? makeSettings()] as const;
    const sets = [...savedSets(...given, { ...form, sets: openedSets(...given) })];
    write(SaveExercise, { ...form, name: 'Жим лёжа', sets });
    await sync();
    const [exercise, ...rest] = unclocked(before);
    expect(unclocked(onPhone())).toEqual([{ ...exercise, name: 'Жим лёжа' }, ...rest]);
    expect(await onServer()).toEqual(onPhone());
  });

  it('of the most sets and the longest texts fits into one command, and so does its restore', async () => {
    // Every set replaced; a control character is the longest one in the envelope's JSON.
    const largest = (first: number): Form => ({
      ...SAVED,
      name: '💪'.repeat(EXERCISE_NAME_MAX_LENGTH),
      note: `а${'\u0001'.repeat(EXERCISE_NOTE_MAX_LENGTH - 1)}`,
      sets: Array.from({ length: EXERCISE_SETS_MAX }, (_, n) =>
        set(testUuid(first + n), 999.99, REPS_MAX),
      ),
    });
    write(CreateExercise, largest(400));
    write(SaveExercise, largest(600));
    const expectLastFits = async () => {
      const [cap] = await db.admin(
        `select public.cmd_max_envelope_bytes() as cap, pg_catalog.octet_length($1::jsonb::text) as size`,
        [String(readOutboxEntries(phone.local).at(-1)?.envelope)],
      );
      expect(Number(cap?.size)).toBeLessThan(Number(cap?.cap));
    };
    await expectLastFits();
    await sync();
    const saved = onPhone();
    expect(await onServer()).toEqual(saved);
    remove();
    await sync();
    expect(await onServer()).toEqual([]);
    undoLast(phone);
    await expectLastFits();
    await sync();
    expect(unclocked(onPhone())).toEqual(unclocked(saved));
    expect(await onServer()).toEqual(onPhone());
  });
});
