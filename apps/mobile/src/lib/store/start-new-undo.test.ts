import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { NOTE_TEXT_MAX_LENGTH, TABLE_NAME, type TableName } from '@tally/shared/model';
import {
  largeWorkout,
  makeNote,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  projectDomainState,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { fromSqlRow } from '../db/row-mapper';
import { MIRRORED_TABLES } from '../db/table-schemas';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { SYNC_ERROR_KIND } from '../sync/report-sync-error';
import { DISPATCH_FAILURE } from './dispatch-types';
import { createHarness, startWorkoutInput } from './testing/harness';
import { TOAST_KIND } from './toast-store';

// "Start new" then "Undo" on this phone (decisions/commands.md): the old workout runs again
// with the same cards, sets, notes and draft, the new one is gone, one workout is active.

const TABLES: readonly TableName[] = [...MIRRORED_TABLES, TABLE_NAME.WorkoutDrafts];
const W = TEST_ID.Workout;

const phoneState = (h: ReturnType<typeof createHarness>) =>
  projectDomainState(
    Object.fromEntries(
      TABLES.map((t) => [t, h.db.all(`select * from ${t}`).map((r) => fromSqlRow(t, r))]),
    ),
  );

describe('"Start new", then "Undo"', () => {
  it.each([
    ['without a done set', makeSet()],
    ['with a done set', makeSet({ status: 'done', doneAt: TEST_NOW })],
  ])('%s: the old workout is back as it was and the only active one', (_, set) => {
    const h = createHarness();
    const draft = {
      id: W,
      userId: TEST_ID.User,
      workoutExerciseId: TEST_ID.Card,
      setId: testUuid(41),
      weightKg: 80,
      reps: null,
      seconds: null,
      distanceM: null,
      rpe: null,
      inputUnit: null,
      inputValue: null,
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
      clientTs: TEST_NOW,
    };
    writeRowChanges(
      h.db,
      seedChanges({
        user_exercises: [makeUserExercise()],
        workouts: [makeWorkout()],
        workout_exercises: [makeWorkoutExercise()],
        sets: [set, makeSet({ id: testUuid(41), setNo: 2 })],
        notes: [makeNote(), makeNote({ id: testUuid(72), workoutExerciseId: TEST_ID.Card })],
        workout_drafts: [draft],
      }),
    );
    const before = phoneState(h);
    expect(h.dispatch(startWorkoutInput(W)).ok).toBe(true);
    expect(h.store.getState().workout?.id).not.toBe(W);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('"Start new" has an undo toast');
    const [inverse] = toast.inverses;
    if (inverse === undefined) throw new Error('"Start new" has one inverse');
    expect(inverse.kind).toBe(COMMAND_KIND.DiscardWorkout);
    const undo = h.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }, { undoable: false });
    expect(undo.ok).toBe(true);
    expect(phoneState(h)).toEqual(before);
    expect(h.db.all('select id from workouts where finished_at is null')).toEqual([{ id: W }]);
    expect(h.store.getState().workout?.id).toBe(W);
  });
});

describe('envelope size', () => {
  const seedRunning = () => {
    const h = createHarness();
    writeRowChanges(
      h.db,
      seedChanges({ user_exercises: [makeUserExercise()], workouts: [makeWorkout()] }),
    );
    return h;
  };

  it('"Start new" of a large workout applies; its toast has no "Undo" and it is reported', () => {
    const h = seedRunning();
    const big = largeWorkout(W, { cards: 20, sets: 5, noteLength: NOTE_TEXT_MAX_LENGTH });
    for (const payload of big.cards) {
      expect(
        h.dispatch({ kind: COMMAND_KIND.AddExercise, source: COMMAND_SOURCE.Ui, payload }).ok,
      ).toBe(true);
    }
    expect(h.dispatch(startWorkoutInput(W)).ok).toBe(true);
    expect(h.toasts.getState().current?.kind).toBe(TOAST_KIND.Info);
    expect(h.reported).toContain(SYNC_ERROR_KIND.EnvelopeTooLarge);
    expect(h.store.getState().workout?.id).not.toBe(W);
  });

  it('a command too large for one envelope is refused before it applies, and reported', () => {
    const h = seedRunning();
    const [card] = largeWorkout(W, { cards: 1, sets: 250, noteLength: NOTE_TEXT_MAX_LENGTH }).cards;
    if (card === undefined) throw new Error('one card');
    const result = h.dispatch({
      kind: COMMAND_KIND.AddExercise,
      source: COMMAND_SOURCE.Ui,
      payload: card,
    });
    expect(result).toMatchObject({ ok: false, reason: DISPATCH_FAILURE.TooLarge });
    expect(h.db.all('select id from workout_exercises')).toEqual([]);
    expect(h.reported).toContain(SYNC_ERROR_KIND.EnvelopeTooLarge);
  });
});
