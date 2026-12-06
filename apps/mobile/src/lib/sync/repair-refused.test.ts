import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, SET_TYPE, SET_TYPE_SOURCE, WEIGHT_UNIT } from '@tally/shared/model';
import {
  makeCommand,
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand, markOutboxRefused } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { writeRowChanges } from '../db/write-row-changes';
import { repairRefused } from './repair-refused';
import { asServerRow, createEngineHarness } from './testing/engine-harness';

const S = TEST_ID.Set;
const REF = { setId: S, workoutExerciseId: TEST_ID.Card };

const refusedAll = (commandId: string) => ({
  commandId,
  result: COMMAND_RESULT.Refused,
  refusalReason: REFUSAL_REASON.SetNotFound,
});

/** An open workout with one card on the phone, the refusing server online. */
const setup = (localSets: ReturnType<typeof makeSet>[] = []) => {
  const harness = createEngineHarness();
  const { h, server } = harness;
  const seed = { workouts: [makeWorkout()], workout_exercises: [makeWorkoutExercise()] };
  writeRowChanges(h.db, seedChanges({ ...seed, sets: localSets }));
  server.answer = (c) => refusedAll(c.commandId);
  return harness;
};

const localSet = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select id, weight_kg from sets where id = ?', [S]);

const addSet = {
  kind: COMMAND_KIND.AddSet,
  source: COMMAND_SOURCE.Ui,
  payload: {
    ...REF,
    setNo: 1,
    roundNo: null,
    setType: SET_TYPE.Work,
    typeSource: SET_TYPE_SOURCE.Auto,
    inputUnit: WEIGHT_UNIT.Kg,
    plannedWeightKg: null,
    plannedReps: null,
    plannedSeconds: null,
    plannedRestSec: null,
  },
};

const editSet = {
  kind: COMMAND_KIND.EditSet,
  source: COMMAND_SOURCE.Ui,
  payload: { ...REF, weightKg: 60 },
};

describe('repair of refused commands', () => {
  it('a refused AddSet removes the local set, then shows the refusal once', async () => {
    const { h, goOnline, engine } = setup();
    expect(h.dispatch(addSet).ok).toBe(true);
    expect(localSet(h.db)).toHaveLength(1);
    h.toasts.setState({ current: null });
    await goOnline();
    expect(localSet(h.db)).toEqual([]);
    expect(h.toasts.getState().current).toMatchObject({ kind: 'refusal' });
    expect(h.db.all('select command_id from outbox')).toEqual([]);
    h.toasts.setState({ current: null });
    await engine.refresh();
    expect(h.toasts.getState().current).toBeNull();
  });

  it("a refused EditSet restores the server's row", async () => {
    const { h, server, goOnline } = setup([makeSet({ weightKg: 50 })]);
    server.rows.sets = [asServerRow(makeSet({ weightKg: 50 }))];
    h.dispatch(editSet);
    expect(localSet(h.db)).toEqual([{ id: S, weight_kg: 60 }]);
    await goOnline();
    expect(localSet(h.db)).toEqual([{ id: S, weight_kg: 50 }]);
  });

  it('a refused EditSet of a row the server does not have deletes it locally', async () => {
    const { h, goOnline } = setup([makeSet({ weightKg: 50 })]);
    h.dispatch(editSet);
    await goOnline();
    expect(localSet(h.db)).toEqual([]);
  });

  it('a repair that cannot reach the server keeps the refusal and retries later', async () => {
    const { h, server, goOnline, engine } = setup();
    h.dispatch(addSet);
    h.toasts.setState({ current: null });
    server.selectsFail = true;
    await goOnline();
    expect(localSet(h.db)).toHaveLength(1);
    expect(h.toasts.getState().current).toBeNull();
    server.selectsFail = false;
    await engine.refresh();
    expect(localSet(h.db)).toEqual([]);
    expect(h.toasts.getState().current).toMatchObject({ kind: 'refusal' });
  });
});

describe('repairRefused', () => {
  it('leaves a row alone while a pending command still touches it', async () => {
    const db = openMigratedNodeDb();
    writeRowChanges(db, seedChanges({ sets: [makeSet()] }));
    const touched = [{ table: 'sets' as const, id: S }];
    const refused = makeCommand(
      COMMAND_KIND.EditSet,
      { ...REF, reps: 5 },
      { commandId: testUuid(1) },
    );
    const pending = makeCommand(
      COMMAND_KIND.EditSet,
      { ...REF, reps: 6 },
      { commandId: testUuid(2) },
    );
    enqueueCommand(db, refused, touched);
    enqueueCommand(db, pending, touched);
    markOutboxRefused(db, testUuid(1), REFUSAL_REASON.SetNotFound);
    const repaired: string[] = [];
    const result = await repairRefused({
      db,
      selectByIds: () => Promise.resolve({ ok: true, rows: [] }),
      onRepaired: (entry) => repaired.push(entry.commandId),
      onUnreadable: () => undefined,
    });
    expect(result).toEqual({ ok: true, repaired: 1 });
    expect(repaired).toEqual([testUuid(1)]);
    expect(db.all('select id from sets')).toEqual([{ id: S }]);
    expect(db.all('select command_id from outbox')).toEqual([{ command_id: testUuid(2) }]);
  });
});
