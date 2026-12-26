import { COMMAND_KIND } from '@tally/shared/commands';
import { EMPTY_SET_VALUES, newSet, weightIn } from '@tally/shared/exercise';
import { namedExerciseOf } from '@tally/shared/model';
import { makeExerciseForm, SQUAT, TEST_ID, testUuid } from '@tally/shared/testing';
import type { ZoneOffset } from '@tally/shared/workout';
import { describe, expect, it } from 'vitest';

import { expectKept, expectUndone } from './testing/expect-kept';
import { type StartedApp, startApp } from './testing/start-app';

// How a workout ends, after the app was killed and started again right after each gesture; and the day it
// stands in, by the clock and the zone of the phone.

const OWN = TEST_ID.Exercise;
const [FIRST, SECOND] = [testUuid(210), testUuid(211)];
const [FIRST_SET, SECOND_SET] = [testUuid(220), testUuid(221)];

const startNow = (app: StartedApp, id: string = TEST_ID.Workout) =>
  app.run({
    kind: COMMAND_KIND.StartWorkout,
    payload: ({ now, today }) => ({ id, startedAt: now, localDay: today() }),
  });

type Card = readonly [id: string, exercise: ReturnType<typeof namedExerciseOf>, setId: string];

/** Each exercise with one set. */
const addTo = (app: StartedApp, workoutId: string, cards: readonly Card[]) => {
  for (const [id, exercise, setId] of cards) {
    const sets = [{ id: setId, ...EMPTY_SET_VALUES, ...weightIn(60, 'kg'), reps: 8 }];
    app.run({
      kind: COMMAND_KIND.AddWorkoutExercise,
      payload: { id, workoutId, ...exercise, sets },
    });
  }
};

/** A workout with an own exercise and one of the catalog, a set each. */
const begin = (app: StartedApp): StartedApp => {
  const sets = [newSet(testUuid(170))];
  app.run({ kind: COMMAND_KIND.CreateExercise, payload: makeExerciseForm({ sets }) });
  startNow(app);
  addTo(app, TEST_ID.Workout, [
    [FIRST, namedExerciseOf(OWN, true), FIRST_SET],
    [SECOND, namedExerciseOf(SQUAT.slug, false), SECOND_SET],
  ]);
  return app;
};
const complete = (app: StartedApp, id: string) =>
  app.run({
    kind: COMMAND_KIND.CompleteWorkoutSet,
    payload: ({ now }) => ({ id, doneAt: now }),
  });
const finish = (app: StartedApp, id: string = TEST_ID.Workout) =>
  app.run({ kind: COMMAND_KIND.FinishWorkout, payload: ({ now }) => ({ id, finishedAt: now }) });
const cancel = (app: StartedApp) =>
  app.run({ kind: COMMAND_KIND.CancelWorkout, payload: { id: TEST_ID.Workout } });

const NONE = { runningWorkout: null, workoutExercises: {}, workoutSets: {} };

describe('after a restart', () => {
  it('a finished workout runs no more, its history is there, and another one begins', () => {
    const app = begin(startApp());
    complete(app, FIRST_SET);
    finish(app);
    const again = expectKept(app, NONE);
    expect(again.rows()).toMatchObject({
      workouts: [{ id: TEST_ID.Workout, state: 'finished' }],
      workout_exercises: [{ id: FIRST, position: 0, exerciseId: OWN }],
      workout_sets: [{ id: FIRST_SET }],
    });
    startNow(again, testUuid(299));
    expectKept(again, { runningWorkout: { id: testUuid(299) }, workoutExercises: {} });
    expect(again.rows().workouts).toHaveLength(2);
  });

  // Requirements 3.2: the number of workouts of an exercise is counted from these rows.
  it('each finished workout is one more of the exercises done in it, and of no other', () => {
    const app = begin(startApp());
    const workoutsOf = (exercise: { readonly exerciseId: string | null }) => {
      const { workouts, workout_exercises: cards } = app.rows();
      const over = workouts.filter(({ state }) => state === 'finished').map(({ id }) => id);
      return cards.filter(
        ({ workoutId, exerciseId }) =>
          over.includes(workoutId) && exerciseId === exercise.exerciseId,
      ).length;
    };
    const [own, squat] = [{ exerciseId: OWN }, { exerciseId: null }];
    complete(app, FIRST_SET);
    expect([workoutsOf(own), workoutsOf(squat)]).toEqual([0, 0]);
    finish(app);
    expect([workoutsOf(own), workoutsOf(squat)]).toEqual([1, 0]);
    startNow(app, testUuid(299));
    addTo(app, testUuid(299), [
      [testUuid(212), namedExerciseOf(OWN, true), testUuid(222)],
      [testUuid(213), namedExerciseOf(SQUAT.slug, false), testUuid(223)],
    ]);
    complete(app, testUuid(222));
    complete(app, testUuid(223));
    finish(app, testUuid(299));
    expect([workoutsOf(own), workoutsOf(squat)]).toEqual([2, 1]);
  });

  it('a cancelled workout is not there, and its «Отменить» brings the same rows, for good', () => {
    const app = begin(startApp());
    expectUndone(app, () => cancel(app));
    cancel(app);
    const again = expectKept(app, NONE);
    expect(again.rows()).toMatchObject({ workouts: [], workout_exercises: [], workout_sets: [] });
  });

  it('an own exercise of the history goes to the archive and comes back, and its workout keeps it', () => {
    const app = begin(startApp());
    complete(app, FIRST_SET);
    finish(app);
    const archive = {
      kind: COMMAND_KIND.ArchiveExercise,
      payload: { id: testUuid(230), ...namedExerciseOf(OWN, true), editsId: testUuid(231) },
    } as const;
    expectUndone(app, () => app.run(archive));
    app.run(archive);
    const again = expectKept(app, { archivedExercises: { [testUuid(230)]: { exerciseId: OWN } } });
    expect(again.rows()).toMatchObject({ workout_exercises: [{ exerciseId: OWN }] });
  });
});

describe('the day of a workout', () => {
  const [EAST, WEST] = [180, -300];

  it.each([
    ['ten to midnight, three hours ahead', '2026-12-26T20:50:00.000Z', EAST, WEST, '2026-12-26'],
    ['ten past midnight, three hours ahead', '2026-12-26T21:10:00.000Z', EAST, WEST, '2026-12-27'],
    ['ten to midnight, five hours behind', '2026-12-27T04:50:00.000Z', WEST, EAST, '2026-12-26'],
    ['ten past midnight, five hours behind', '2026-12-27T05:10:00.000Z', WEST, EAST, '2026-12-27'],
  ])(
    'is that of «Начать» at %s, though it ends an hour later in another zone',
    (_name, startedAt, ahead, later, day) => {
      let now = startedAt;
      let zone = ahead;
      const readZone: ZoneOffset = () => zone;
      const app = begin(startApp(undefined, { clock: () => new Date(now), zone: readZone }));
      const workout = { id: TEST_ID.Workout, startedAt, localDay: day };
      expect(app.rows()).toMatchObject({ workouts: [{ ...workout, state: 'running' }] });
      zone = later;
      now = new Date(Date.parse(startedAt) + 3_600_000).toISOString();
      const again = app.restart();
      complete(again, FIRST_SET);
      finish(again);
      const finished = { ...workout, state: 'finished', finishedAt: now };
      expect(again.restart().rows()).toMatchObject({ workouts: [finished] });
    },
  );
});
