import { COMMAND_KIND, COMMAND_SOURCE, ROW_CHANGE_OP } from '@tally/shared/commands';
import { addExercisePayload, makeCardSet, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { writeRowChanges } from '@/lib/db/write-row-changes';
import { EMPTY_PROJECTION } from '@/lib/store/app-state';
import { runInverses } from '@/lib/store/dispatch-group';
import { projectModel } from '@/lib/store/project-model';
import { projectInto } from '@/lib/store/store-writes';
import { startWorkoutInput } from '@/lib/store/testing/harness';

import { createWorkoutFixture, type WorkoutFixture } from '../testing/workout-fixture';
import { ROW_FIELD } from './row-values';

// Last time's sets are cached per workout and exercise; every way history changes invalidates
// the cache: the store's exercise info always equals one read from scratch.

const K = COMMAND_KIND;
const UI = COMMAND_SOURCE.Ui;
const EXERCISE = testUuid(6000);
/** The fixture's first history set (workout 0, card 0, set 1). */
const HISTORY_SET = testUuid(1000000 + 1);
const HISTORY_CARD = testUuid(100000 + 1);

const lastTime = (f: WorkoutFixture) =>
  f.h.store.getState().exerciseInfo[EXERCISE]?.previousSets.map((s) => s.weightKg) ?? null;

const expectFresh = (f: WorkoutFixture) => {
  const fresh = projectModel(createSqliteReadModel(f.h.db, TEST_ID.User), EMPTY_PROJECTION);
  expect(f.h.store.getState().exerciseInfo).toEqual(fresh.exerciseInfo);
};

const workoutId = (f: WorkoutFixture) => f.h.store.getState().workout?.id ?? '';

const logWeight = (f: WorkoutFixture, kg: number) => {
  f.actions.setValue(ROW_FIELD.Weight, kg);
  f.actions.check();
};

const finish = (f: WorkoutFixture) =>
  f.h.dispatch({
    kind: K.FinishWorkout,
    source: UI,
    payload: ({ now }) => ({ workoutId: workoutId(f), finishedAt: now, finishKind: 'manual' }),
  });

const startWithCard = (f: WorkoutFixture, replaces?: string) => {
  f.h.dispatch(startWorkoutInput(replaces));
  const card = testUuid(7900);
  const sets = [makeCardSet({ id: testUuid(7901), setNo: 1 })];
  const payload = addExercisePayload(card, 0, {
    workoutId: workoutId(f),
    exerciseId: EXERCISE,
    sets,
  });
  f.h.dispatch({ kind: K.AddExercise, source: UI, payload });
};

describe('the history cache', () => {
  it('Finish, then a new workout: last time is the finished one', () => {
    const f = createWorkoutFixture({ cards: 1, sets: 2, history: 1 });
    logWeight(f, 120);
    finish(f);
    expectFresh(f);
    startWithCard(f);
    expect(lastTime(f)).toEqual([120]);
    expectFresh(f);
  });

  it('Reopen: the reopened workout is not its own last time', () => {
    const f = createWorkoutFixture({ cards: 1, sets: 2, history: 1 });
    const id = workoutId(f);
    logWeight(f, 120);
    finish(f);
    f.h.dispatch({ kind: K.ReopenWorkout, source: UI, payload: { workoutId: id } });
    expect(lastTime(f)).toEqual([100, 100, 100]);
    expectFresh(f);
  });

  it('"Start new", then Discard by its Undo: back to the old workout and its last time', () => {
    const f = createWorkoutFixture({ cards: 1, sets: 2, history: 1 });
    const old = workoutId(f);
    logWeight(f, 120);
    startWithCard(f, old);
    expectFresh(f);
    const toast = f.h.toasts.getState().current;
    if (toast?.kind === 'undo') runInverses(f.h.dispatch, toast.inverses, UI, f.h.gesture);
    expectFresh(f);
  });

  it('an edit of a history set while a workout runs', () => {
    const f = createWorkoutFixture({ cards: 1, sets: 2, history: 1 });
    const payload = { setId: HISTORY_SET, workoutExerciseId: HISTORY_CARD, weightKg: 105 };
    expect(f.h.dispatch({ kind: K.EditSet, source: UI, payload }).ok).toBe(true);
    expect(lastTime(f)).toEqual([105, 100, 100]);
    expectFresh(f);
  });

  it('a pull or a Realtime record of history rows: the sync projection reads it again', () => {
    const f = createWorkoutFixture({ cards: 1, sets: 2, history: 1 });
    writeRowChanges(f.h.db, [
      {
        table: 'sets',
        op: ROW_CHANGE_OP.Update,
        id: HISTORY_SET,
        patch: { weightKg: 90 },
        clientTs: '2030-01-01T00:00:00.000Z',
      },
    ]);
    projectInto(f.h.store, createSqliteReadModel(f.h.db, TEST_ID.User), { history: true });
    expect(lastTime(f)).toEqual([90, 100, 100]);
    expectFresh(f);
  });
});
