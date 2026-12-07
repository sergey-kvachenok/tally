import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, WEIGHT_UNIT } from '@tally/shared/model';
import {
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_SET_REF,
  TEST_ID,
  testIsoAt,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { TOAST_KIND } from '../store/toast-store';
import { asServerRow, createEngineHarness } from './testing/engine-harness';

// The phone-only active-row draft has no server copy: "Discard" never asks the server for
// it (a table the server does not have would fail the whole discard), keeps it while its set
// is there, and its "Undo" brings back a draft the discard took along.

const activate = {
  kind: COMMAND_KIND.ActivateRow,
  source: COMMAND_SOURCE.Ui,
  payload: TEST_SET_REF,
};

const logSet = {
  kind: COMMAND_KIND.LogSet,
  source: COMMAND_SOURCE.Ui,
  payload: {
    ...TEST_SET_REF,
    weightKg: 100,
    reps: 5,
    seconds: null,
    distanceM: null,
    rpe: null,
    inputUnit: WEIGHT_UNIT.Kg,
    inputValue: 100,
    plannedRestSec: null,
    actualRestSec: null,
    doneAt: testIsoAt(60),
  },
};

const typeReps = (reps: number) => ({
  kind: COMMAND_KIND.SetDraft,
  source: COMMAND_SOURCE.Ui,
  payload: { ...TEST_SET_REF, reps },
});

const editSet = {
  kind: COMMAND_KIND.EditSet,
  source: COMMAND_SOURCE.Ui,
  payload: { ...TEST_SET_REF, weightKg: 60 },
};

/** A workout with one pending set on the phone and the server; the server refuses commands. */
const setup = () => {
  const harness = createEngineHarness();
  const rows = { workouts: [makeWorkout()], workout_exercises: [makeWorkoutExercise()] };
  writeRowChanges(harness.h.db, seedChanges({ ...rows, sets: [makeSet()] }));
  harness.server.rows.sets = [asServerRow(makeSet())];
  harness.server.answer = (c) => ({
    commandId: c.commandId,
    result: COMMAND_RESULT.Refused,
    refusalReason: REFUSAL_REASON.SetNotFound,
  });
  expect(harness.h.dispatch(activate).ok).toBe(true);
  return harness;
};

const statusOfSet = (harness: ReturnType<typeof setup>) =>
  harness.h.db.all('select status from sets where id = ?', [TEST_ID.Set]);

const drafts = (harness: ReturnType<typeof setup>) =>
  harness.h.db.all('select set_id from workout_drafts');

describe('"Discard" and the active-row draft', () => {
  it('a refused LogSet (it deleted the draft) is discarded: the server set is back', async () => {
    const harness = setup();
    harness.h.dispatch(logSet);
    await harness.goOnline();
    expect(countOutbox(harness.h.db).quarantined).toBe(1);
    await harness.engine.discardUnsaved();
    expect(countOutbox(harness.h.db).quarantined).toBe(0);
    expect(statusOfSet(harness)).toEqual([{ status: 'pending' }]);
    expect(harness.h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Restore });
  });

  it('keeps the draft of a set the server still has; Undo keeps it too', async () => {
    const harness = setup();
    harness.h.dispatch(editSet);
    await harness.goOnline();
    await harness.engine.discardUnsaved();
    expect(drafts(harness)).toEqual([{ set_id: TEST_ID.Set }]);
    const toast = harness.h.toasts.getState().current;
    if (toast?.kind !== TOAST_KIND.Restore) throw new Error('a discard offers its Undo');
    toast.restore();
    expect(drafts(harness)).toEqual([{ set_id: TEST_ID.Set }]);
    expect(harness.h.db.all('select weight_kg from sets')).toEqual([{ weight_kg: 60 }]);
  });

  it('Undo keeps a draft typed after the discard (it is newer)', async () => {
    const harness = setup();
    harness.h.dispatch(typeReps(3));
    harness.h.dispatch(editSet);
    await harness.goOnline();
    await harness.engine.discardUnsaved();
    const toast = harness.h.toasts.getState().current;
    harness.h.dispatch(typeReps(9));
    if (toast?.kind !== TOAST_KIND.Restore) throw new Error('a discard offers its Undo');
    toast.restore();
    expect(harness.h.db.all('select reps from workout_drafts')).toEqual([{ reps: 9 }]);
  });
});
