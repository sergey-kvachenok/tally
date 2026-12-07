import { COMMAND_KIND } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import {
  fixedClock,
  makeCommand,
  makeSet,
  makeWorkoutExercise,
  TEST_ID,
  TEST_SET_REF,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from '../db/outbox';
import { readDeferredRows } from '../db/pull-deferred';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { createAppStore } from '../store/app-store';
import { applyForeignCommand, FOREIGN_OUTCOME } from './foreign-command';
import { retryDeferred } from './retry-deferred';
import { createFakeServer } from './testing/fakes';
import { fakeGateway } from './testing/fake-gateway';

// Phone B cannot apply phone A's RemoveExercise (its copy of the workout never arrived), and B
// has its own unsent command on one of the card's sets. The card's rows are fetched again by
// id: what the server no longer has goes, the row B's pending command holds waits for it.

const S2 = testUuid(41);

/** Phone B: card C with sets 1 and 2, no workout row; a pending EditSet of set 2. */
const phoneB = () => {
  const db = openMigratedNodeDb();
  const seed = {
    workout_exercises: [makeWorkoutExercise()],
    sets: [makeSet(), makeSet({ id: S2, setNo: 2 })],
  };
  writeRowChanges(db, seedChanges(seed));
  const edit = makeCommand(
    COMMAND_KIND.EditSet,
    { ...TEST_SET_REF, setId: S2, reps: 6 },
    { commandId: testUuid(600) },
  );
  enqueueCommand(db, edit, [{ table: TABLE_NAME.Sets, id: S2 }]);
  return db;
};

const removedOnA = {
  command_id: testUuid(601),
  device_id: TEST_ID.OtherDevice,
  result: COMMAND_RESULT.Applied,
  payload: makeCommand(
    COMMAND_KIND.RemoveExercise,
    { workoutExerciseId: TEST_ID.Card },
    { deviceId: TEST_ID.OtherDevice, commandId: testUuid(601), clientTs: testIsoAt(30) },
  ),
};

describe('a delete another device made reaches this phone', () => {
  it('B sees the card removal made on A even with its own queue', async () => {
    const db = phoneB();
    const deps = {
      db,
      store: createAppStore(),
      userId: TEST_ID.User,
      deviceId: TEST_ID.Device,
      clock: fixedClock(),
    };
    expect(applyForeignCommand(deps, removedOnA)).toBe(FOREIGN_OUTCOME.NeedsPull);
    expect(
      readDeferredRows(db)
        .map((row) => row.id)
        .sort(),
    ).toEqual([TEST_ID.Card, TEST_ID.Set, S2].sort());
    const server = createFakeServer();
    server.online = true;
    const retried = await retryDeferred({
      db,
      selectByIds: fakeGateway(server).selectByIds,
      report: () => undefined,
    });
    expect(retried.ok).toBe(true);
    expect(db.all('select id from workout_exercises')).toEqual([]);
    expect(db.all('select id from sets')).toEqual([{ id: S2 }]);
    expect(readDeferredRows(db).map((row) => row.id)).toEqual([S2]);
  });
});
