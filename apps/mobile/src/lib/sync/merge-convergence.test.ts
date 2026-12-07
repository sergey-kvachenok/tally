import { COMMAND_KIND, COMMAND_SOURCE, type Command } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import {
  addExercisePayload,
  createMemoryModel,
  fixedClock,
  makeCardSet,
  makeCommand,
  makeSettings,
  makeUserExercise,
  projectDomainState,
  TEST_ID,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { fromSqlRow } from '../db/row-mapper';
import { seedChanges } from '../db/testing/seed';
import { MIRRORED_TABLES } from '../db/table-schemas';
import { writeRowChanges } from '../db/write-row-changes';
import { asServerRow, createEngineHarness } from './testing/engine-harness';
import { settle } from './testing/fakes';

// Phone 1 touched a catalog exercise and added a card with it; its commands reach the server
// first and this phone (2) through Realtime while this phone's own copy waits in its outbox.
// After the flush and the pull this phone holds exactly the server's rows, merged row included
// (decisions/commands.md, merge rules).

const K = COMMAND_KIND;
const CATALOG = testUuid(90);
const [E1, E2] = [testUuid(35), testUuid(36)];
const [C1, C2] = [testUuid(26), testUuid(27)];
const [S1, S2] = [testUuid(141), testUuid(142)];
const touch = (id: string) => upsertExercisePayload(id, { catalogId: CATALOG, name: null });
const PHONE_1: Command[] = [
  makeCommand(K.UpsertExercise, touch(E1), {
    deviceId: TEST_ID.OtherDevice,
    commandId: testUuid(700),
    clientTs: testIsoAt(0),
  }),
  makeCommand(
    K.AddExercise,
    addExercisePayload(C1, 0, { exerciseId: E1, sets: [makeCardSet({ id: S1 })] }),
    { deviceId: TEST_ID.OtherDevice, commandId: testUuid(701), clientTs: testIsoAt(1) },
  ),
];

/** Rows of the mirrored tables, projected like the memory model's domainState(). */
const phoneState = (db: ReturnType<typeof createEngineHarness>['h']['db']) =>
  projectDomainState(
    Object.fromEntries(
      MIRRORED_TABLES.map((table) => [
        table,
        db.all(`select * from ${table}`).map((row) => fromSqlRow(table, row)),
      ]),
    ),
  );

describe('merged library rows through Realtime and pull', () => {
  it('this phone ends with the server rows, the merged row included', async () => {
    const { h, server, goOnline } = createEngineHarness();
    await settle();
    h.db.run(
      `insert into catalog_exercises (id, slug, type, equipment, default_step_kg, default_step_lb, catalog_version)
       values (?, 'bench-press', 'weight_reps', 'barbell', 2.5, 5, 1)`,
      [CATALOG],
    );
    const twin = createMemoryModel(
      { user_settings: [makeSettings()], user_exercises: [makeUserExercise()] },
      TEST_ID.User,
      [CATALOG],
    );
    const start = makeCommand(
      K.StartWorkout,
      {
        workoutId: TEST_ID.Workout,
        templateId: null,
        templateVersionId: null,
        programRoundItemId: null,
        startedAt: testIsoAt(0),
        defaultRestSec: 90,
        displayUnit: 'kg',
      },
      { clientTs: testIsoAt(0), commandId: testUuid(699) },
    );
    twin.execute(start, fixedClock());
    writeRowChanges(
      h.db,
      seedChanges({
        user_exercises: twin.rows(TABLE_NAME.UserExercises),
        workouts: twin.rows(TABLE_NAME.Workouts),
      }),
    );
    const mine = [
      h.dispatch({ kind: K.UpsertExercise, source: COMMAND_SOURCE.Ui, payload: touch(E2) }),
      h.dispatch({
        kind: K.AddExercise,
        source: COMMAND_SOURCE.Ui,
        payload: addExercisePayload(C2, 0, { exerciseId: E2, sets: [makeCardSet({ id: S2 })] }),
      }),
    ].map((result) => {
      if (!result.ok) throw new Error('this phone applies its own commands');
      return result.command;
    });
    for (const command of PHONE_1) {
      server.listener?.({
        command_id: command.commandId,
        device_id: TEST_ID.OtherDevice,
        result: COMMAND_RESULT.Applied,
        payload: command,
        applied_at: testIsoAt(2),
      });
    }
    for (const command of [...PHONE_1, ...mine])
      expect(twin.execute(command, fixedClock()).ok).toBe(true);
    for (const table of MIRRORED_TABLES) server.rows[table] = twin.rows(table).map(asServerRow);
    await goOnline();
    expect(server.received.map((c) => c.commandId)).toEqual(mine.map((c) => c.commandId));
    const state = phoneState(h.db);
    expect(state).toEqual(
      projectDomainState(Object.fromEntries(MIRRORED_TABLES.map((t) => [t, twin.rows(t)]))),
    );
    expect(twin.getExercise(E2)?.mergedInto).toBe(E1);
    expect(twin.getWorkoutExercise(C2)?.exerciseId).toBe(E1);
  });
});

describe('undo of a reorder after a card came from another phone', () => {
  it('restores the order of the known cards and keeps the new card after them', async () => {
    const { h, server } = createEngineHarness();
    // Realtime subscribes once the gateway has seen the stored user's session.
    await settle();
    const twin = createMemoryModel({ user_exercises: [makeUserExercise()] });
    const start = makeCommand(K.StartWorkout, {
      workoutId: TEST_ID.Workout,
      templateId: null,
      templateVersionId: null,
      programRoundItemId: null,
      startedAt: testIsoAt(0),
      defaultRestSec: 90,
      displayUnit: 'kg',
    });
    twin.execute(start, fixedClock());
    for (const [card, n] of [
      [C1, 0],
      [C2, 1],
    ] as const) {
      twin.execute(
        makeCommand(K.AddExercise, addExercisePayload(card, n), { commandId: testUuid(710 + n) }),
        fixedClock(),
      );
    }
    writeRowChanges(
      h.db,
      seedChanges({
        user_exercises: twin.rows(TABLE_NAME.UserExercises),
        workouts: twin.rows(TABLE_NAME.Workouts),
        workout_exercises: twin.rows(TABLE_NAME.WorkoutExercises),
      }),
    );
    h.dispatch({
      kind: K.ReorderExercise,
      source: COMMAND_SOURCE.Ui,
      payload: { workoutId: TEST_ID.Workout, order: [C2, C1], source: 'manual' },
    });
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('a reorder has an undo toast');
    const foreign = makeCommand(K.AddExercise, addExercisePayload(testUuid(28), 0), {
      deviceId: TEST_ID.OtherDevice,
      commandId: testUuid(720),
    });
    server.listener?.({
      command_id: foreign.commandId,
      device_id: TEST_ID.OtherDevice,
      result: COMMAND_RESULT.Applied,
      payload: foreign,
      applied_at: testIsoAt(2),
    });
    const [inverse] = toast.inverses;
    if (inverse === undefined) throw new Error('expected one inverse');
    expect(h.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }, { undoable: false }).ok).toBe(
      true,
    );
    const cards = h.db.all('select id, position from workout_exercises order by position');
    expect(cards).toEqual([
      { id: C1, position: 0 },
      { id: C2, position: 1 },
      { id: testUuid(28), position: 2 },
    ]);
  });
});
