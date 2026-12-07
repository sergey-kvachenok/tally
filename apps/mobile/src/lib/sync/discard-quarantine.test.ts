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

import { countOutbox, enqueueCommand, markOutboxRefused } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { writeRowChanges } from '../db/write-row-changes';
import { TOAST_KIND } from '../store/toast-store';
import { discardQuarantine } from './discard-quarantine';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { asServerRow, createEngineHarness } from './testing/engine-harness';

const S = TEST_ID.Set;
const REF = { setId: S, workoutExerciseId: TEST_ID.Card };

/** An open workout with one card on the phone, the refusing server online. */
const setup = (localSets: ReturnType<typeof makeSet>[]) => {
  const harness = createEngineHarness();
  const { h, server } = harness;
  const seed = { workouts: [makeWorkout()], workout_exercises: [makeWorkoutExercise()] };
  writeRowChanges(h.db, seedChanges({ ...seed, sets: localSets }));
  server.answer = (c) => ({
    commandId: c.commandId,
    result: COMMAND_RESULT.Refused,
    refusalReason: REFUSAL_REASON.SetNotFound,
  });
  return harness;
};

/** The dispatched commands go out and are quarantined; the toast area starts empty. */
const sendRefused = async (harness: ReturnType<typeof setup>) => {
  await harness.goOnline();
  harness.h.toasts.setState({ current: null });
};

const localSet = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select id, weight_kg from sets where id = ?', [S]);

const outboxRows = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select * from outbox order by client_ts');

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

describe('"Discard" of the not-saved commands', () => {
  it("puts rows back to the server's copies, removes the commands, then offers Undo", async () => {
    const harness = setup([makeSet({ weightKg: 50 })]);
    const { h, server, engine } = harness;
    h.dispatch(editSet);
    await sendRefused(harness);
    server.rows.sets = [asServerRow(makeSet({ weightKg: 50 }))];
    expect(localSet(h.db)).toEqual([{ id: S, weight_kg: 60 }]);
    await engine.discardUnsaved();
    expect(localSet(h.db)).toEqual([{ id: S, weight_kg: 50 }]);
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
    expect(h.store.getState().sync.quarantined).toBe(0);
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Restore });
  });

  it('a row the server does not have is deleted; Undo restores rows and outbox exactly', async () => {
    const harness = setup([]);
    const { h, engine } = harness;
    h.dispatch(addSet);
    h.dispatch(editSet);
    await sendRefused(harness);
    const before = { set: localSet(h.db), outbox: outboxRows(h.db) };
    expect(before.outbox).toHaveLength(2);
    await engine.discardUnsaved();
    expect(localSet(h.db)).toEqual([]);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== TOAST_KIND.Restore) throw new Error('a discard offers its Undo');
    toast.restore();
    expect({ set: localSet(h.db), outbox: outboxRows(h.db) }).toEqual(before);
    expect(h.store.getState().sync.quarantined).toBe(2);
    expect(h.store.getState().setsById[S]?.weightKg).toBe(60);
  });

  it('a "Retry" tapped while a discard runs is ignored', async () => {
    const harness = setup([]);
    const { h, server, engine } = harness;
    h.dispatch(addSet);
    await sendRefused(harness);
    const discarding = engine.discardUnsaved();
    engine.retryUnsaved();
    await discarding;
    await engine.refresh();
    expect(server.received).toHaveLength(1);
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Restore });
  });

  it('without the server nothing changes; the failure is reported and said', async () => {
    const harness = setup([]);
    const { h, server, engine, reported } = harness;
    h.dispatch(addSet);
    await sendRefused(harness);
    server.selectsFail = true;
    await engine.discardUnsaved();
    expect(localSet(h.db)).toHaveLength(1);
    expect(countOutbox(h.db).quarantined).toBe(1);
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Info });
    expect(reported.map((r) => r.kind)).toContain(SYNC_ERROR_KIND.Quarantine);
  });
});

describe('discardQuarantine', () => {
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
    const result = await discardQuarantine({
      db,
      selectByIds: () => Promise.resolve({ ok: true, rows: [] }),
      report: () => undefined,
    });
    expect(result).toMatchObject({ ok: true, discarded: 1 });
    expect(db.all('select id from sets')).toEqual([{ id: S }]);
    expect(db.all('select command_id from outbox')).toEqual([{ command_id: testUuid(2) }]);
  });
});
