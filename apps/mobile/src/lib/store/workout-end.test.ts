import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  makeExercise,
  makeHistory,
  SQUAT,
  TEST_DAY,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from '../db/sqlite-read-model';
import { countingDb } from '../db/testing/counting-db';
import { failingDb } from '../db/testing/failing-db';
import { seedChanges } from '../db/testing/seed';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { writeRowChanges } from '../db/write-row-changes';
import { INITIAL_APP_STATE } from './app-state';
import { readPastTimes, registerHistory } from './history-reader';
import { projectModel } from './project-model';
import { openSettingsDb } from './testing/harness';
import { expectProjected, projectionOf, seededPick } from './testing/projected';
import { EXERCISES, runningApp, SLUGS } from './testing/running-app';

const { Workouts, WorkoutExercises, WorkoutSets } = TABLE_NAME;
const FIRST_CARD = 1_000;

const start = (id: string) => ({ id, startedAt: TEST_NOW, localDay: TEST_DAY });

/** Finished workouts, each with an exercise of three sets. */
const historyOf = (workouts: number) =>
  seedChanges(
    makeHistory(
      Array.from({ length: workouts }, () => ({
        cards: [{ key: SQUAT.slug, sets: [{}, {}, {}] }],
      })),
    ),
  );

describe('the end of a workout in the store', () => {
  it.each([1, 2, 3])(
    'what is shown is what is stored, and the history stays as it was written (seed %i)',
    (seed) => {
      const h = runningApp();
      const pick = seededPick(seed);
      const model = createSqliteReadModel(h.db);
      const state = h.store.getState;
      const finished = () => {
        const over = model.rows(Workouts).filter((workout) => workout.state === 'finished');
        const cards = over.flatMap(({ id }) => model.getWorkoutExercises(id));
        return { over, cards, sets: model.getWorkoutSets(cards.map(({ id }) => id)) };
      };
      let history = finished();
      let undo: ReturnType<typeof h.run>['inverse'] = null;
      const seen = { finished: 0, cancelled: 0, undone: 0, refused: 0, deleted: 0 };
      for (let step = 0; step < 150; step += 1) {
        const n = 10_000 + step * 10;
        const running = state().runningWorkout;
        const sets = Object.values(state().workoutSets);
        const toDo = sets.filter(({ doneAt }) => doneAt === null);
        const gesture = pick(8);
        if (undo !== null && gesture < 3) {
          const before = model.rows(Workouts);
          const isUndone = h.dispatch(undo, { undoable: false }).ok;
          seen[isUndone ? 'undone' : 'refused'] += 1;
          if (!isUndone) expect(model.rows(Workouts)).toEqual(before);
          undo = null;
        } else if (running === null) {
          h.run(COMMAND_KIND.StartWorkout, start(testUuid(n)));
        } else if (gesture < 4 || sets.length === 0) {
          const offered = [...Object.keys(state().exercises), ...SLUGS];
          h.add(n, offered[pick(offered.length)] ?? '', 1 + pick(3), running.id);
        } else if (gesture === 4 && toDo.length > 0) {
          const { id = '' } = toDo[pick(toDo.length)] ?? {};
          h.run(COMMAND_KIND.CompleteWorkoutSet, { id, doneAt: TEST_NOW });
        } else if (gesture === 5 && step % 3 === 0) {
          // Own exercises run out otherwise, and one of the history is refused.
          const id = EXERCISES[pick(2)] ?? '';
          const result = h.dispatch({ kind: COMMAND_KIND.DeleteExercise, payload: { id } });
          if (result.ok) undo = result.inverse;
          seen.deleted += result.ok ? 1 : 0;
        } else if (toDo.length === sets.length) {
          undo = h.run(COMMAND_KIND.CancelWorkout, { id: running.id }).inverse;
          seen.cancelled += 1;
        } else {
          h.run(COMMAND_KIND.FinishWorkout, { id: running.id, finishedAt: testIsoAt(step) });
          seen.finished += 1;
          expect(finished()).toMatchObject({ over: { length: history.over.length + 1 } });
          history = finished();
          undo = null;
        }
        expectProjected(h);
        expect(finished()).toEqual(history);
        const own = Object.values(state().workoutExercises);
        expect(own.every(({ workoutId }) => workoutId === state().runningWorkout?.id)).toBe(true);
      }
      expect(Math.min(seen.finished, seen.cancelled, seen.undone)).toBeGreaterThan(0);
    },
  );

  it('the store and the reads of a start do not grow with the history', () => {
    const readWith = (workouts: number) => {
      const db = countingDb(openSettingsDb());
      const h = runningApp(db);
      h.add(FIRST_CARD, SQUAT.slug, 3);
      writeRowChanges(db, historyOf(workouts));
      const model = createSqliteReadModel(db);
      db.reset();
      const shown = projectionOf(projectModel(model, INITIAL_APP_STATE));
      return { shown, statements: db.byOp() };
    };
    const none = readWith(0);
    expect(readWith(40)).toEqual(none);
    expect(none.statements).toMatchObject({
      [`select ${Workouts}`]: 1,
      [`select ${WorkoutExercises}`]: 1,
      [`select ${WorkoutSets}`]: 1,
    });
  });

  it.each([1, 20])('a finish is under a ceiling, with a history or without (%i cards)', (cards) => {
    const db = countingDb(openSettingsDb());
    const h = runningApp(db);
    writeRowChanges(db, historyOf(cards));
    for (let card = 0; card < cards; card += 1) h.add(FIRST_CARD + card * 10, SQUAT.slug, 3);
    // The one done stands last: every other card goes before it, and it gets another place.
    const last = FIRST_CARD + (cards - 1) * 10;
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(last + 1), doneAt: TEST_NOW });
    let notified = 0;
    h.store.subscribe(() => {
      notified += 1;
    });
    db.reset();
    h.run(COMMAND_KIND.FinishWorkout, { id: TEST_ID.Workout, finishedAt: testIsoAt(9) });
    expect(db.statements()).toBeLessThanOrEqual(cards === 1 ? 8 : 14);
    expect(notified).toBe(1);
    const model = createSqliteReadModel(db);
    expect(model.getWorkoutExercises(TEST_ID.Workout)).toMatchObject([
      { id: testUuid(last), position: 0 },
    ]);
    expectProjected(h);
  });

  it('a finish makes the number of workouts of each exercise that was done one more, and of no other', () => {
    const h = runningApp();
    writeRowChanges(h.db, historyOf(2));
    const model = createSqliteReadModel(h.db);
    const counts = () => [SQUAT.slug, ...EXERCISES].map((key) => model.countFinishedWorkouts(key));
    h.add(FIRST_CARD, SQUAT.slug, 1);
    // The same one twice is one workout more.
    h.add(FIRST_CARD + 10, SQUAT.slug, 1);
    h.add(FIRST_CARD + 20, EXERCISES[0], 2);
    h.add(FIRST_CARD + 30, EXERCISES[1], 1);
    for (const set of [1, 11, 21]) {
      h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(FIRST_CARD + set), doneAt: TEST_NOW });
    }
    expect(counts()).toEqual([2, 0, 0]);
    h.run(COMMAND_KIND.FinishWorkout, { id: TEST_ID.Workout, finishedAt: testIsoAt(9) });
    expect(counts()).toEqual([3, 1, 0]);
  });

  it('what a gesture read of the history is forgotten when it is rolled back', () => {
    const h = runningApp();
    const model = createSqliteReadModel(h.db);
    registerHistory(model);
    const last = () => readPastTimes(SQUAT.slug, makeExercise()).last;
    h.add(FIRST_CARD, SQUAT.slug, 1);
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(FIRST_CARD + 1), doneAt: TEST_NOW });
    expect(() =>
      h.gesture(() => {
        h.run(COMMAND_KIND.FinishWorkout, { id: TEST_ID.Workout, finishedAt: testIsoAt(9) });
        expect(last()).toMatchObject({ localDay: TEST_DAY });
        throw new Error('bug in the gesture');
      }),
    ).toThrow('bug in the gesture');
    expect(model.getWorkout(TEST_ID.Workout)?.state).toBe('running');
    expect(last()).toBeNull();
    registerHistory(null);
  });

  it('a failure in the middle of a finish, a cancel or its «Отменить» leaves all as it was', () => {
    const db = failingDb(openSettingsDb());
    const h = runningApp(db);
    const model = createSqliteReadModel(db);
    /** The gesture is tried with every one of its writes failing; then it works. */
    const tryAll = (gesture: Parameters<typeof h.dispatch>[0], writes: readonly string[]) => {
      const [stored, shown] = [snapshotLocalDb(db), h.store.getState()];
      for (const write of writes) {
        db.failOnce(write);
        expect(h.dispatch(gesture, { undoable: false })).toMatchObject({ ok: false });
        expect(snapshotLocalDb(db)).toEqual(stored);
        expect(h.store.getState()).toBe(shown);
      }
      const result = h.dispatch(gesture, { undoable: false });
      expect(result.ok).toBe(true);
      expectProjected(h);
      return result.ok ? result.inverse : null;
    };
    const deletes = [WorkoutSets, WorkoutExercises].map((table) => `DELETE FROM ${table}`);
    const inserts = [WorkoutSets, WorkoutExercises, Workouts].map((table) => `INTO ${table}`);
    h.add(FIRST_CARD, SQUAT.slug, 2);
    h.add(FIRST_CARD + 10, EXERCISES[0], 2);
    const id = TEST_ID.Workout;
    const undo = tryAll({ kind: COMMAND_KIND.CancelWorkout, payload: { id } }, [
      ...deletes,
      `DELETE FROM ${Workouts}`,
      'RELEASE',
    ]);
    if (undo === null) throw new Error('no «Отменить»');
    tryAll(undo, [...inserts, 'RELEASE']);
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(FIRST_CARD + 11), doneAt: TEST_NOW });
    tryAll({ kind: COMMAND_KIND.FinishWorkout, payload: { id, finishedAt: testIsoAt(9) } }, [
      ...deletes,
      ...inserts.slice(1),
      'RELEASE',
    ]);
    expect(model.getWorkoutExercises(id)).toMatchObject([
      { id: testUuid(FIRST_CARD + 10), position: 0 },
    ]);
    expect(model.getWorkout(id)?.state).toBe('finished');
  });

  it('a clock set back before the start is reported, and the workout is finished without an end', () => {
    const h = runningApp();
    h.add(FIRST_CARD, SQUAT.slug, 1);
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(FIRST_CARD + 1), doneAt: TEST_NOW });
    expect(h.reported).toEqual([]);
    h.run(COMMAND_KIND.FinishWorkout, { id: TEST_ID.Workout, finishedAt: testIsoAt(-60) });
    expect(h.reported).toEqual(['settled']);
    expect(createSqliteReadModel(h.db).getWorkout(TEST_ID.Workout)).toMatchObject({
      state: 'finished',
      finishedAt: null,
    });
    expect(h.store.getState().runningWorkout).toBeNull();
  });

  it('a report of it that throws changes neither the answer nor what is shown', () => {
    const h = runningApp();
    h.add(FIRST_CARD, SQUAT.slug, 1);
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(FIRST_CARD + 1), doneAt: TEST_NOW });
    h.reported.push = () => {
      throw new Error('no log');
    };
    const payload = { id: TEST_ID.Workout, finishedAt: testIsoAt(-60) };
    const answer = h.dispatch({ kind: COMMAND_KIND.FinishWorkout, payload });
    expect(answer).toEqual({ ok: true, inverse: null });
    expect(createSqliteReadModel(h.db).getWorkout(TEST_ID.Workout)?.state).toBe('finished');
    expect(h.store.getState().runningWorkout).toBeNull();
    expectProjected(h);
  });

  it.each([1, 20])('a cancel and its «Отменить» are under a ceiling (%i cards)', (cards) => {
    const db = countingDb(openSettingsDb());
    const h = runningApp(db);
    for (let card = 0; card < cards; card += 1) {
      h.add(FIRST_CARD + card * 10, EXERCISES[card % 2] ?? '', 3);
    }
    const before = projectionOf(h.store.getState());
    db.reset();
    const { inverse } = h.run(COMMAND_KIND.CancelWorkout, { id: TEST_ID.Workout });
    expect(db.statements()).toBeLessThanOrEqual(12);
    expectProjected(h);
    if (inverse === null) throw new Error('no «Отменить»');
    db.reset();
    expect(h.dispatch(inverse, { undoable: false }).ok).toBe(true);
    expect(db.statements()).toBeLessThanOrEqual(15);
    expect(projectionOf(h.store.getState())).toEqual(before);
  });
});
