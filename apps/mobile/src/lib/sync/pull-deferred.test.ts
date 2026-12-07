import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import {
  COMMAND_RESULT,
  SET_TYPE,
  SET_TYPE_SOURCE,
  TABLE_NAME,
  WEIGHT_UNIT,
} from '@tally/shared/model';
import {
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { deferRow, readDeferredRows } from '../db/pull-deferred';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { retryDeferred } from './retry-deferred';
import { asServerRow, createEngineHarness } from './testing/engine-harness';
import { createFakeServer } from './testing/fakes';
import { fakeGateway } from './testing/fake-gateway';

const Y = testUuid(402);

const addSet4 = {
  kind: COMMAND_KIND.AddSet,
  source: COMMAND_SOURCE.Ui,
  payload: ({ newId }: { newId: () => string }) => ({
    setId: newId(),
    workoutExerciseId: TEST_ID.Card,
    setNo: 4,
    roundNo: null,
    setType: SET_TYPE.Work,
    typeSource: SET_TYPE_SOURCE.Auto,
    inputUnit: WEIGHT_UNIT.Kg,
    plannedWeightKg: null,
    plannedReps: null,
    plannedSeconds: null,
    plannedRestSec: null,
  }),
};

describe('deferred server rows', () => {
  it('a server row that clashes with a set made during the pull is written later', async () => {
    const { h, server, engine, goOnline, reported } = createEngineHarness();
    const seed = { workouts: [makeWorkout()], workout_exercises: [makeWorkoutExercise()] };
    writeRowChanges(h.db, seedChanges(seed));
    const serverSet4 = makeSet({
      id: Y,
      setNo: 4,
      updatedAt: testIsoAt(5),
      clientTs: testIsoAt(5),
    });
    server.rows.sets = [asServerRow(serverSet4)];
    server.afterPage = (scope) => {
      // The user adds set 4 while the pull waits for the network.
      if (scope === 'sets' && h.db.all('select 1 from outbox').length === 0) h.dispatch(addSet4);
    };
    await goOnline();
    expect(readDeferredRows(h.db).map((r) => r.id)).toEqual([Y]);
    expect(reported.map((r) => r.kind)).toEqual([SYNC_ERROR_KIND.RowWrite]);
    server.afterPage = () => undefined;
    server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Applied });
    await engine.refresh();
    expect(h.db.all('select id, set_no from sets')).toEqual([{ id: Y, set_no: 4 }]);
    expect(readDeferredRows(h.db)).toEqual([]);
  });

  it('an unreadable deferred copy is reported once and counts as not written', async () => {
    const db = openMigratedNodeDb();
    deferRow(db, { table: TABLE_NAME.Sets, id: Y, clientTs: testIsoAt(5) });
    const server = createFakeServer();
    server.online = true;
    server.rows.sets = [{ id: Y, updated_at: testIsoAt(5) }];
    const reported: string[] = [];
    const deps = {
      db,
      selectByIds: fakeGateway(server).selectByIds,
      report: (kind: string) => reported.push(kind),
    };
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 0 });
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 0 });
    expect(reported).toEqual([SYNC_ERROR_KIND.UnreadableRow]);
    server.rows.sets = [asServerRow(makeSet({ id: Y, setNo: 4 }))];
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 1 });
    expect(readDeferredRows(db)).toEqual([]);
  });
});
