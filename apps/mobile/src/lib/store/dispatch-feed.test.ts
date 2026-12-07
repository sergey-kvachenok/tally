import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import {
  addExercisePayload,
  makeCardSet,
  makeUserExercise,
  TEST_ID,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { EMPTY_PROJECTION } from './app-state';
import { projectModel } from './project-model';
import { createHarness, type Harness, startWorkoutInput } from './testing/harness';

const K = COMMAND_KIND;
const ui = COMMAND_SOURCE.Ui;
const [CARD, SET, NOTE] = [testUuid(22), testUuid(140), testUuid(71)];

/** A running workout (dispatch-made id) and the default exercise in the library. */
const started = (): { h: Harness; workoutId: string } => {
  const h = createHarness();
  writeRowChanges(h.db, seedChanges({ user_exercises: [makeUserExercise()] }));
  const result = h.dispatch(startWorkoutInput());
  if (!result.ok) throw new Error('expected a running workout');
  return { h, workoutId: (result.command.payload as { workoutId: string }).workoutId };
};

const addCard = (h: Harness, workoutId: string) =>
  h.dispatch({
    kind: K.AddExercise,
    source: ui,
    payload: addExercisePayload(CARD, 0, {
      workoutId,
      sets: [makeCardSet({ id: SET })],
      note: { noteId: NOTE, text: 'Seat on 4' },
    }),
  });

const undoLast = (h: Harness) => {
  const toast = h.toasts.getState().current;
  if (toast?.kind !== 'undo') throw new Error('expected an undo toast');
  const [inverse] = toast.inverses;
  if (inverse === undefined) throw new Error('expected one inverse');
  return h.dispatch({ ...inverse, source: ui }, { undoable: false });
};

describe('dispatch of the S3 feed commands', () => {
  it('writes a card with its sets and note, projects it and records the touched rows', () => {
    const { h, workoutId } = started();
    expect(addCard(h, workoutId).ok).toBe(true);
    expect(h.store.getState().exercises.map((card) => card.id)).toEqual([CARD]);
    expect(h.store.getState().setsByCard[CARD]?.map((set) => set.id)).toEqual([SET]);
    const model = createSqliteReadModel(h.db, TEST_ID.User);
    expect(model.getNotesOfWorkout(workoutId).map((note) => note.text)).toEqual(['Seat on 4']);
    const touched = h.db.all("select touched from outbox where kind = 'AddExercise'")[0]?.touched;
    expect(JSON.parse(String(touched))).toEqual([
      { table: 'workout_exercises', id: CARD },
      { table: 'sets', id: SET },
      { table: 'notes', id: NOTE },
    ]);
  });

  it('removes a card and brings all of it back through the toast', () => {
    const { h, workoutId } = started();
    addCard(h, workoutId);
    const model = createSqliteReadModel(h.db, TEST_ID.User);
    const before = [model.getWorkoutExercise(CARD), model.getSet(SET), model.getNote(NOTE)];
    h.dispatch({ kind: K.RemoveExercise, source: ui, payload: { workoutExerciseId: CARD } });
    expect(h.store.getState().exercises).toEqual([]);
    expect(model.getNote(NOTE)).toBeNull();
    expect(undoLast(h).ok).toBe(true);
    const after = [model.getWorkoutExercise(CARD), model.getSet(SET), model.getNote(NOTE)];
    expect(after.map((row) => row?.id)).toEqual(before.map((row) => row?.id));
    expect(after[1]).toMatchObject({ setNo: 1, plannedWeightKg: 100 });
  });

  it('creates an exercise from the search sheet without an undo toast', () => {
    const { h } = started();
    h.toasts.setState({ current: null });
    const payload = upsertExercisePayload(testUuid(32), { name: 'Hip thrust' });
    expect(h.dispatch({ kind: K.UpsertExercise, source: ui, payload }).ok).toBe(true);
    expect(createSqliteReadModel(h.db, TEST_ID.User).getExercise(testUuid(32))?.name).toBe(
      'Hip thrust',
    );
    expect(h.toasts.getState().current).toBeNull();
  });

  it('keeps the active row and its draft out of the outbox and across a restart', () => {
    const { h, workoutId } = started();
    addCard(h, workoutId);
    const pending = countPending(h.db).normal;
    const ref = { setId: SET, workoutExerciseId: CARD };
    h.dispatch({ kind: K.ActivateRow, source: ui, payload: ref });
    h.dispatch({ kind: K.SetDraft, source: ui, payload: { ...ref, weightKg: 102.5, reps: 8 } });
    const lb = { ...ref, rpe: 8.5, inputUnit: 'lb', inputValue: 226 } as const;
    h.dispatch({ kind: K.SetDraft, source: ui, payload: lb });
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.store.getState().draft).toMatchObject({
      setId: SET,
      weightKg: 102.5,
      reps: 8,
      rpe: 8.5,
      inputUnit: 'lb',
      inputValue: 226,
    });
    const restarted = projectModel(createSqliteReadModel(h.db, TEST_ID.User), EMPTY_PROJECTION);
    expect(restarted.draft).toEqual(h.store.getState().draft);
    expect(restarted.draft?.id).toBe(workoutId);
  });
});
