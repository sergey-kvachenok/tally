import { TABLE_NAME, TABLE_NAMES, WEIGHT_UNIT, WORKOUT_TEST_ID } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeExercise,
  makeExerciseSet,
  makeSettings,
  projectDomainState,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { act, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { TodayScreen } from './today-screen';
import { WorkoutScreen } from './workout-screen';

// What a workout done on the screens leaves in the database (requirements 5.1, 5.2, 5.5): every field of
// every row but its clocks, which go with step 3b.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { tap, typeIn } = gesturesOn(() => document.body);
let m: Mounted | null = null;
const show = (screen: ReactNode) => {
  m?.unmount();
  m = mountWithToasts(screen);
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  m?.unmount();
  m = null;
  vi.useRealTimers();
});

/**
 * `seconds` after ten. The clock says one more at each reading: a command that asks for the time or an
 * id reads it, and every write does.
 */
const at = (seconds: number): string => `2026-01-05T10:00:0${seconds}.000Z`;

/** A tap, and longer than two taps that are one. */
const tapSlowly = (id: string) => {
  tap(id);
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const add = (id: string) => {
  tap(WORKOUT_TEST_ID.Add);
  tap(WORKOUT_TEST_ID.FoldAll);
  tapSlowly(WORKOUT_TEST_ID.offered(id));
};

it('started, two exercises added, a number changed, a set done: exactly these rows', () => {
  restartIds();
  const app = startAppHarness(makeCatalog(1, DEADLIFT));
  const own = makeExercise({ id: testUuid(301), weightUnit: WEIGHT_UNIT.Kg });
  const { Kg } = WEIGHT_UNIT;
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Exercises]: [own],
    [TABLE_NAME.ExerciseSets]: [
      makeExerciseSet({ exerciseId: own.id, weight: 60, weightUnit: Kg, reps: 8 }),
    ],
  });
  show(<TodayScreen />);
  tap(WORKOUT_TEST_ID.Start);
  show(<WorkoutScreen />);
  add(own.id);
  typeIn(`${WORKOUT_TEST_ID.Set}-weight-field`, '62,5');
  tapSlowly(WORKOUT_TEST_ID.Complete);
  add(DEADLIFT.slug);

  const of = { userId: TEST_ID.User };
  const [WORKOUT, OWN_CARD, OWN_SET, CARD, SET] = [1001, 1002, 1003, 1004, 1005].map(testUuid);
  const card = {
    ...of,
    workoutId: WORKOUT,
    type: 'weight_reps',
    recordsDistance: false,
    recordsTime: false,
    recordsReps: false,
    weightUnit: 'kg',
    distanceUnit: 'km',
    weightStep: 2.5,
    ownWeightStep: null,
    usesOwnWeightStep: false,
  };
  const set = { ...of, position: 0, timeSec: null, distance: null };
  const rows = projectDomainState(
    Object.fromEntries(TABLE_NAMES.map((table) => [table, app.rows(table)])),
  );
  expect(rows.workouts).toEqual([{ ...of, id: WORKOUT, startedAt: at(1), finishedAt: null }]);
  expect(rows.workout_exercises).toEqual([
    {
      ...card,
      id: OWN_CARD,
      position: 0,
      exerciseSlug: null,
      exerciseId: own.id,
    },
    {
      ...card,
      id: CARD,
      position: 1,
      exerciseSlug: 'deadlift',
      exerciseId: null,
    },
  ]);
  expect(rows.workout_sets).toEqual([
    {
      ...set,
      id: OWN_SET,
      workoutExerciseId: OWN_CARD,
      weight: 62.5,
      reps: 8,
      doneAt: at(6),
    },
    {
      ...set,
      id: SET,
      workoutExerciseId: CARD,
      weight: null,
      reps: null,
      doneAt: null,
    },
  ]);
  app.stop();
});
