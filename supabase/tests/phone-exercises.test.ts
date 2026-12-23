import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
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
import { createSqliteReadModel } from '../../apps/mobile/src/lib/db/sqlite-read-model';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import { SYNC_CLASS } from '../../apps/mobile/src/lib/sync/outcome-class';
import { type Row, SchemaDb } from './harness';
import { createPhone, type Phone, refuseOnServer, startApp } from './phone';
import { storedRows } from './stored-rows';

// An own exercise with its sets on the phone, on the server and between them: the phone is the
// production runtime (phone.ts), the server the replayed migrations. A create and a save are the
// commands whose rows are made and deleted, so they show what an update of one row cannot.

type Form = ReturnType<typeof makeExerciseForm>;
type Kind = typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise;
const SERVER_CLOCKS: readonly string[] = ['updatedAt', 'createdAt'];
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

  const write = (kind: Kind, payload: Form): string => {
    const result = phone.runtime.dispatch({ kind, source: COMMAND_SOURCE.Ui, payload });
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
    return result.command.commandId;
  };
  const sync = async (): Promise<void> => {
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
  };
  /** The fields both sides store: the server's own clocks are its own. */
  const compared = (rows: readonly Row[]): readonly Row[] =>
    rows
      .map((row) =>
        Object.fromEntries(Object.entries(row).filter(([field]) => !SERVER_CLOCKS.includes(field))),
      )
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const onPhone = (): readonly Row[] => {
    const model = createSqliteReadModel(phone.local, TEST_ID.User);
    return compared([...model.rows(TABLE_NAME.Exercises), ...model.rows(TABLE_NAME.ExerciseSets)]);
  };
  const onServer = async (): Promise<readonly Row[]> =>
    compared([
      ...(await storedRows(db, TABLE_NAME.Exercises)),
      ...(await storedRows(db, TABLE_NAME.ExerciseSets)),
    ]);
  const refuse = async (kind: Kind, form: Form): Promise<string> => {
    const id = write(kind, form);
    await refuseOnServer(db, phone, id);
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    return id;
  };
  const undo = (): void => {
    const { current } = phone.toasts.getState();
    if (current?.kind !== 'discarded') throw new Error('no «Отменить»');
    current.undo();
  };

  it('made and saved without a network is on the server what it is on the phone', async () => {
    write(CreateExercise, CREATED);
    write(SaveExercise, SAVED);
    await sync();
    const rows = await onServer();
    expect(rows).toEqual(onPhone());
    expect(rows).toMatchObject([
      { name: 'Жим лёжа', usesOwnEquipment: true, ownWeightStep: 7.5, restSec: 0, workoutCount: 0 },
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
    const unclocked = (rows: readonly Row[]) => rows.map((row) => ({ ...row, clientTs: null }));
    const [exercise, ...rest] = unclocked(before);
    expect(unclocked(onPhone())).toEqual([{ ...exercise, name: 'Жим лёжа' }, ...rest]);
    expect(await onServer()).toEqual(onPhone());
  });

  it('of the most sets and the longest texts fits into one command', async () => {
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
    const [cap] = await db.admin(
      `select public.cmd_max_envelope_bytes() as cap, pg_catalog.octet_length($1::jsonb::text) as size`,
      [String(readOutboxEntries(phone.local).at(-1)?.envelope)],
    );
    expect(Number(cap?.size)).toBeLessThan(Number(cap?.cap));
    await sync();
    expect(await onServer()).toEqual(onPhone());
  });
});
