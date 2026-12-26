import catalogSource from '@tally/shared/catalog.json';
import {
  COMMAND_KIND,
  COMMAND_SOURCE,
  type PayloadOf,
  ROW_CHANGE_OP,
  SERVER_REFUSAL,
} from '@tally/shared/commands';
import { EMPTY_SET_VALUES, newSet, weightIn } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { TABLE_NAME } from '@tally/shared/model';
import { makeExerciseForm, makeWorkout, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { enqueueCommand } from '../../apps/mobile/src/lib/db/outbox';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import { writeRowChanges } from '../../apps/mobile/src/lib/db/write-row-changes';
import { catalogLoadSql } from '../seed/catalog-load';
import {
  deletedByStranger,
  refuseCommand,
  rowsOnPhone,
  rowsOnServer,
  syncAll,
  undoDiscard,
  unclocked,
  undoLast,
} from './compared-rows';
import { SchemaDb, tableOf } from './harness';
import { applied, createPhone, type Phone, startApp } from './phone';

// A running workout on the phone, on the server and between them, as phone-exercises.test.ts has the
// library: made without the network, sent, restarted in the middle, with an exercise deleted from it, and
// a second one that must never be there.

const { Workouts, WorkoutExercises, WorkoutSets, Exercises, ExerciseSets } = TABLE_NAME;
const TABLES = [Workouts, WorkoutExercises, WorkoutSets, Exercises, ExerciseSets];
const source = COMMAND_SOURCE.Ui;
const PRESS = testUuid(210);
const PULL = testUuid(211);
const PRESS_SET = testUuid(220);
const PULL_SETS = [testUuid(221), testUuid(222)] as const;

describe('a running workout', () => {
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

  const start = (id: string = TEST_ID.Workout): string =>
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.StartWorkout,
        source,
        payload: ({ now }) => ({ id, startedAt: now }),
      }),
    ).command.commandId;
  const add = (payload: PayloadOf<typeof COMMAND_KIND.AddWorkoutExercise>): void => {
    applied(phone.runtime.dispatch({ kind: COMMAND_KIND.AddWorkoutExercise, source, payload }));
  };
  const setAt = (id: string, values: Partial<typeof EMPTY_SET_VALUES> = {}) => ({
    id,
    ...EMPTY_SET_VALUES,
    ...values,
  });
  const edit = (payload: PayloadOf<typeof COMMAND_KIND.EditWorkoutSet>): string =>
    applied(phone.runtime.dispatch({ kind: COMMAND_KIND.EditWorkoutSet, source, payload })).command
      .commandId;
  const complete = (id: string): string =>
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.CompleteWorkoutSet,
        source,
        payload: ({ now }) => ({ id, doneAt: now }),
      }),
    ).command.commandId;
  const removeExercise = (): string =>
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.DeleteExercise,
        source,
        payload: { id: TEST_ID.Exercise },
      }),
    ).command.commandId;
  /**
   * «Завершить» comes with step 9v: a stored command of another kind stands for it, and what it writes is
   * the workout's row with its end.
   */
  const finish = (): string => {
    const [workout] = rowsOnPhone(phone, [Workouts]);
    const clientTs = testIsoAt(40);
    const row = { ...makeWorkout(), ...workout, finishedAt: clientTs };
    const change = {
      table: Workouts,
      op: ROW_CHANGE_OP.Upsert,
      id: TEST_ID.Workout,
      row,
      clientTs,
    } as const;
    const commandId = testUuid(240);
    writeRowChanges(phone.local, [change]);
    enqueueCommand(phone.local, {
      commandId,
      clientTs,
      deviceId: TEST_ID.Device,
      kind: COMMAND_KIND.StartWorkout,
      source,
      payload: {},
      changes: [change],
    });
    phone = startApp(phone);
    return commandId;
  };
  /** «Жим в Смите» of the user, 60 × 8, and «Становая тяга» of the catalog without numbers. */
  const begin = (): void => {
    applied(
      phone.runtime.dispatch({
        kind: COMMAND_KIND.CreateExercise,
        source,
        payload: makeExerciseForm({
          sets: [{ ...newSet(TEST_ID.ExerciseSet), ...weightIn(60, 'kg'), reps: 8 }],
        }),
      }),
    );
    start();
    const workoutId = TEST_ID.Workout;
    add({
      id: PRESS,
      workoutId,
      exerciseSlug: null,
      exerciseId: TEST_ID.Exercise,
      sets: [setAt(PRESS_SET, { ...weightIn(60, 'kg'), reps: 8 })],
    });
    add({
      id: PULL,
      workoutId,
      exerciseSlug: 'deadlift',
      exerciseId: null,
      sets: PULL_SETS.map((id) => setAt(id, { reps: 5 })),
    });
    edit({ id: PULL_SETS[0], weight: 100 });
    complete(PRESS_SET);
  };
  const sync = () => syncAll(phone);
  const onPhone = () => rowsOnPhone(phone, TABLES);
  const onServer = () => rowsOnServer(db, TABLES);

  it('made without the network is the same on the server once it is sent', async () => {
    begin();
    expect(rowsOnPhone(phone, [Workouts, WorkoutSets])).toMatchObject([
      { id: TEST_ID.Workout, finishedAt: null },
      { id: PRESS_SET, position: 0, weight: 60, reps: 8, doneAt: expect.any(String) as string },
      { id: PULL_SETS[0], position: 0, weight: 100, reps: 5, doneAt: null },
      { id: PULL_SETS[1], position: 1, weight: 100, reps: 5, doneAt: null },
    ]);
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(await onServer()).toHaveLength(8);
  });

  it('goes on after a restart in the middle', async () => {
    begin();
    const { workouts, workoutExerciseIds, workoutSets, workoutSetIds } = phone.store.getState();
    expect(workoutExerciseIds).toEqual({ [TEST_ID.Workout]: [PRESS, PULL] });
    phone = startApp(phone);
    expect(phone.store.getState()).toMatchObject({
      workouts,
      workoutExerciseIds,
      workoutSets,
      workoutSetIds,
    });
    complete(PULL_SETS[0]);
    await sync();
    expect(await onServer()).toEqual(onPhone());
  });

  it('loses the cards of an exercise deleted with it, and has them again with «Отменить»', async () => {
    begin();
    await sync();
    const before = unclocked(onPhone());
    removeExercise();
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(await rowsOnServer(db, [WorkoutExercises])).toMatchObject([{ id: PULL, position: 0 }]);
    undoLast(phone);
    await sync();
    expect(await onServer()).toEqual(onPhone());
    expect(unclocked(onPhone())).toEqual(before);
  });

  // PRESS is the first card, with a done set; PULL the second one.
  describe('a refused change over rows the server has', () => {
    const REPS = { id: PULL_SETS[1], reps: 6 };
    const editLater = (): string => edit(REPS);
    /** An exercise of its own: a finished workout takes no change. */
    const createLater = (): string =>
      applied(
        phone.runtime.dispatch({
          kind: COMMAND_KIND.CreateExercise,
          source,
          payload: makeExerciseForm({ id: testUuid(250), sets: [newSet(testUuid(251))] }),
        }),
      ).command.commandId;
    const cardPlaces = () =>
      rowsOnPhone(phone, [WorkoutExercises]).map(({ id, position }) => [id, position]);

    it.each([
      [
        'of the workout: its end',
        finish,
        createLater,
        () => {
          expect(rowsOnPhone(phone, [Workouts])).toMatchObject([{ finishedAt: testIsoAt(40) }]);
        },
      ],
      [
        'of the cards: one deleted with its done set, the other moved up',
        removeExercise,
        editLater,
        () => {
          expect(cardPlaces()).toEqual([[PULL, 0]]);
        },
      ],
      [
        'of a set: done',
        () => complete(PULL_SETS[0]),
        editLater,
        () => {
          expect(phone.store.getState().workoutSets[PULL_SETS[0]]?.doneAt).not.toBeNull();
        },
      ],
    ])('%s goes with «Убрать» and comes back with «Отменить»', async (_, act, later, isThere) => {
      begin();
      await sync();
      const account = await onServer();
      const refused = act();
      const waiting = later();
      await refuseCommand(db, phone, refused);
      const queue = [
        [refused, SERVER_REFUSAL.InvalidPayload],
        [waiting, null],
      ];
      expect(queuedCommands(phone.local)).toEqual(queue);
      isThere();
      const before = snapshotLocalDb(phone.local);

      await phone.runtime.refusal.discard();
      undoDiscard(phone);
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      const { workouts, workoutExerciseIds, workoutSets } = phone.store.getState();
      phone = startApp(phone);
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      expect(phone.store.getState()).toMatchObject({ workouts, workoutExerciseIds, workoutSets });
      isThere();

      await phone.runtime.refusal.discard();
      /** The server's rows, and over them what the waiting change wrote. */
      const isAccount = () => {
        const changed = later === editLater ? [REPS.id] : [testUuid(250), testUuid(251)];
        const others = (rows: Awaited<ReturnType<typeof onServer>>) =>
          rows.filter(({ id }) => !changed.includes(String(id)));
        expect(others(onPhone())).toEqual(others(account));
        expect(cardPlaces()).toEqual([
          [PRESS, 0],
          [PULL, 1],
        ]);
        expect(phone.store.getState().workoutSets[REPS.id]).toMatchObject({
          reps: later === editLater ? 6 : 5,
          doneAt: null,
        });
        expect(queuedCommands(phone.local)).toEqual([[waiting, null]]);
      };
      isAccount();
      phone = startApp(phone);
      isAccount();
      await sync();
      expect(await onServer()).toEqual(onPhone());
      expect(queuedCommands(phone.local)).toEqual([]);
    });
  });

  it('of an account is not touched by a command of another one', async () => {
    begin();
    await sync();
    const aimed = [
      { table: WorkoutExercises, id: PRESS },
      { table: WorkoutSets, id: PRESS_SET },
    ];
    expect(await deletedByStranger(db, COMMAND_KIND.DeleteExercise, aimed)).toEqual([
      SERVER_REFUSAL.InvalidPayload,
      SERVER_REFUSAL.InvalidPayload,
    ]);
    expect(await onServer()).toEqual(onPhone());
  });

  it('is refused by its own code where the account has another one, again too', async () => {
    await sync();
    await db.insert(tableOf(Workouts), {
      ...makeWorkout({ id: testUuid(230) }),
      clientTs: testIsoAt(0),
      updatedAt: testIsoAt(0),
    });
    const id = start();
    phone.server.loseNextAnswer();
    await phone.runtime.syncOnce();
    // The answer to the resent command comes from the log.
    await phone.runtime.syncOnce();
    expect(queuedCommands(phone.local)).toEqual([[id, SERVER_REFUSAL.ActiveWorkoutExists]]);
    expect(phone.store.getState().sync).toMatchObject({ refused: 1 });
    const logged = await db.admin(
      'select refusal_reason from public.command_log where command_id = $1',
      [id],
    );
    expect(logged).toEqual([{ refusal_reason: 'active_workout_exists' }]);
    await phone.runtime.refusal.discard();
    expect(rowsOnPhone(phone, [Workouts])).toEqual([]);
  });

  // A phone never has two (decisions/offline.md, "The user decides about a refusal").
  describe('beside another one', () => {
    const NEXT = testUuid(231);
    const isRunning = () =>
      rowsOnPhone(phone, [Workouts]).map(({ id, finishedAt }) => [id, finishedAt === null]);
    const toast = () => phone.toasts.getState().current;

    it('is not made by «Отменить» of a removed start', async () => {
      await sync();
      await refuseCommand(db, phone, start());
      await phone.runtime.refusal.discard();
      const undo = phone.toasts.getState().current;
      start(NEXT);
      const before = snapshotLocalDb(phone.local);
      if (undo?.kind !== 'discarded') throw new Error('no «Отменить»');
      undo.undo();
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      expect(isRunning()).toEqual([[NEXT, true]]);
      expect(toast()).toMatchObject({ message: { key: MESSAGE_KEY.ToastUndoFailed } });
    });

    it('is not made by «Убрать» of a refused finish', async () => {
      start();
      await sync();
      const finished = finish();
      start(NEXT);
      await refuseCommand(db, phone, finished);
      const before = snapshotLocalDb(phone.local);
      await phone.runtime.refusal.discard();
      expect(snapshotLocalDb(phone.local)).toEqual(before);
      expect(isRunning()).toEqual([
        [TEST_ID.Workout, false],
        [NEXT, true],
      ]);
      expect(toast()).toMatchObject({ message: { key: MESSAGE_KEY.ToastDiscardFailed } });
    });
  });
});
