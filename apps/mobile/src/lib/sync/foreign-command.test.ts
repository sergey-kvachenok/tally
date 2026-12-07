import { COMMAND_KIND, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  fixedClock,
  makeCommand,
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  TEST_NOW,
  TEST_SET_REF,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand, markOutboxRefused } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { createAppStore } from '../store/app-store';
import { applyForeignCommand, FOREIGN_OUTCOME } from './foreign-command';

const start = makeCommand(
  COMMAND_KIND.StartWorkout,
  {
    workoutId: TEST_ID.Workout,
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: TEST_NOW,
    defaultRestSec: 90,
    displayUnit: WEIGHT_UNIT.Kg,
  },
  { deviceId: TEST_ID.OtherDevice, commandId: testUuid(500) },
);

const logRow = (overrides: Record<string, unknown> = {}) => ({
  command_id: start.commandId,
  device_id: TEST_ID.OtherDevice,
  result: COMMAND_RESULT.Applied,
  payload: start,
  ...overrides,
});

const setup = () => {
  const db = openMigratedNodeDb();
  const store = createAppStore();
  const deps = { db, store, userId: TEST_ID.User, deviceId: TEST_ID.Device, clock: fixedClock() };
  return { db, store, deps };
};

describe('Realtime: a command from another device', () => {
  it('applies through the local applier and reaches the store', () => {
    const { db, store, deps } = setup();
    expect(applyForeignCommand(deps, logRow())).toBe(FOREIGN_OUTCOME.Applied);
    const workout = createSqliteReadModel(db, TEST_ID.User).getWorkout(TEST_ID.Workout);
    expect(workout?.activeDeviceId).toBe(TEST_ID.OtherDevice);
    expect(store.getState().workout?.id).toBe(TEST_ID.Workout);
  });

  it('ignores refused rows and rows of this device', () => {
    const { deps } = setup();
    expect(applyForeignCommand(deps, logRow({ result: COMMAND_RESULT.Refused }))).toBe(
      FOREIGN_OUTCOME.Ignored,
    );
    expect(applyForeignCommand(deps, logRow({ device_id: TEST_ID.Device }))).toBe(
      FOREIGN_OUTCOME.Ignored,
    );
  });

  it('asks for a pull for a kind this build does not implement or a local refusal', () => {
    const { deps } = setup();
    const unknownKind = { ...start, kind: COMMAND_KIND.AddExercise, payload: {} };
    expect(applyForeignCommand(deps, logRow({ payload: unknownKind }))).toBe(
      FOREIGN_OUTCOME.NeedsPull,
    );
    applyForeignCommand(deps, logRow());
    expect(applyForeignCommand(deps, logRow())).toBe(FOREIGN_OUTCOME.NeedsPull);
    expect(applyForeignCommand(deps, { nonsense: true })).toBe(FOREIGN_OUTCOME.NeedsPull);
  });

  it('leaves a row a quarantined command holds unchanged and asks for a pull', () => {
    const { db, deps } = setup();
    writeRowChanges(db, seedChanges({ workouts: [makeWorkout()], sets: [makeSet()] }));
    writeRowChanges(db, seedChanges({ workout_exercises: [makeWorkoutExercise()] }));
    const mine = makeCommand(COMMAND_KIND.EditSet, { ...TEST_SET_REF, weightKg: 60 });
    enqueueCommand(db, mine, [{ table: TABLE_NAME.Sets, id: TEST_ID.Set }]);
    markOutboxRefused(db, mine.commandId, REFUSAL_REASON.SetNotFound);
    const theirs = makeCommand(
      COMMAND_KIND.EditSet,
      { ...TEST_SET_REF, weightKg: 80 },
      { deviceId: TEST_ID.OtherDevice, commandId: testUuid(501), clientTs: testIsoAt(30) },
    );
    const record = logRow({ command_id: theirs.commandId, payload: theirs });
    expect(applyForeignCommand(deps, record)).toBe(FOREIGN_OUTCOME.NeedsPull);
    expect(db.all('select weight_kg from sets')).toEqual([{ weight_kg: null }]);
  });
});
