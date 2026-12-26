import { EXERCISE_TYPE, MUSCLE_GROUP, TABLE_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  makeCatalog,
  makeExercise,
  makeExerciseForm,
  makeExerciseSet,
  makeHistory,
  makeSettings,
  makeWorkout,
  type PastWorkout,
  SQUAT,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TOAST_TEST_ID } from '@/components/ui';
import { failingDb } from '@/lib/db/testing/failing-db';
import { shownCatalogStore } from '@/lib/store/shown-catalog-store';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { forgetWorkoutUi } from './workout-ui-store';
import { useEnterWorkout } from './use-enter-workout';

// What an exercise starts from as it enters a workout (requirements 3.2 «Без программы»), over the real
// dispatcher and SQLite. Which time is the best and which the last: past-times.test.ts.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const OWN = makeExercise({
  id: testUuid(301),
  name: 'Жим лёжа',
  muscleGroup: MUSCLE_GROUP.Chest,
  weightUnit: WEIGHT_UNIT.Kg,
});
const { Exercises, ExerciseSets, Workouts, WorkoutExercises, WorkoutSets, UserSettings } =
  TABLE_NAME;

let app: AppHarness;
/** Every query, in order. */
let asked: string[];
let disk: ReturnType<typeof failingDb>;
let m: Mounted;
const hook: { current: ReturnType<typeof useEnterWorkout> | null } = { current: null };
const { find } = gesturesOn(() => document.body);
const Gestures = () => {
  const enter = useEnterWorkout(TEST_ID.Workout);
  useEffect(() => {
    hook.current = enter;
  }, [enter]);
  return null;
};

beforeEach(() => {
  restartIds();
  forgetWorkoutUi();
  const db = openSettingsDb();
  asked = [];
  disk = failingDb({
    ...db,
    all: (sql, values) => {
      asked.push(sql);
      return db.all(sql, values);
    },
  });
  app = startAppHarness(makeCatalog(1, SQUAT), disk);
  app.seed({
    [UserSettings]: [makeSettings()],
    [Workouts]: [makeWorkout()],
    [Exercises]: [OWN],
    [ExerciseSets]: [
      makeExerciseSet({
        id: testUuid(302),
        exerciseId: OWN.id,
        weight: 40,
        weightUnit: 'kg',
        reps: 12,
      }),
    ],
  });
  m = mountWithToasts(<Gestures />);
});
afterEach(() => {
  m.unmount();
  app.stop();
});

const bench = (day: string, sets: readonly (readonly [number, number])[]): PastWorkout => ({
  workout: { localDay: day },
  cards: [{ key: OWN.id, isOwn: true, sets: sets.map(([weight, reps]) => ({ weight, reps })) }],
});
const add = (id: string): boolean => {
  let isAdded = false;
  act(() => {
    isAdded = hook.current?.add(id, 'Жим лёжа') ?? false;
  });
  return isAdded;
};
/** The numbers of the sets of the card at `place` of the running workout, none of them done. */
const cardAt = (place: number) => {
  const cards = app.rows(WorkoutExercises).filter((row) => row.workoutId === TEST_ID.Workout);
  const card = cards.find(({ position }) => position === place);
  const sets = app.rows(WorkoutSets).filter((set) => set.workoutExerciseId === card?.id);
  expect(sets.every(({ doneAt }) => doneAt === null)).toBe(true);
  return [...sets]
    .sort((a, b) => a.position - b.position)
    .map(({ weight, reps }) => `${String(weight)}×${String(reps)}`);
};

describe('an exercise starts from', () => {
  it('its best time, with as many sets, not from its last one', () => {
    const past = [
      bench('2025-12-01', [
        [90, 5],
        [100, 5],
      ]),
      bench('2025-12-03', [
        [90, 8],
        [90, 8],
        [90, 8],
      ]),
    ];
    app.seed(makeHistory(past));
    expect(add(OWN.id)).toBe(true);
    expect(cardAt(0)).toEqual(['90×5', '100×5']);
  });

  it('the library while it has no finished workout, and after its type was changed', () => {
    add(OWN.id);
    expect(cardAt(0)).toEqual(['40×12']);
    const { cards } = bench('2025-12-01', [[20, 10]]);
    const asBody = cards.map((card) => ({ ...card, settings: { type: EXERCISE_TYPE.Bodyweight } }));
    app.seed(makeHistory([{ cards: asBody }]));
    add(OWN.id);
    expect(cardAt(1)).toEqual(['40×12']);
  });

  it('a time in kilograms, read in the pounds it has now', () => {
    app.seed({
      ...makeHistory([
        bench('2025-12-01', [
          [102.5, 5],
          [100, 5],
        ]),
      ]),
      [Exercises]: [{ ...OWN, weightUnit: WEIGHT_UNIT.Lb }],
    });
    add(OWN.id);
    // Requirements 3.2 «Единицы»: by the step of 5 lb.
    expect(cardAt(0)).toEqual(['225×5', '220×5']);
  });

  it('a time of a catalog exercise, found by its slug', () => {
    app.seed(makeHistory([{ cards: [{ key: SQUAT.slug, sets: [{ weight: 120, reps: 3 }] }] }]));
    add(SQUAT.slug);
    expect(cardAt(0)).toEqual(['120×3']);
  });
});

describe('the history', () => {
  const readingHistory = (gesture: () => void): readonly string[] => {
    asked.length = 0;
    gesture();
    return asked.filter((sql) => sql.includes('JOIN'));
  };

  it('is read in one statement, however long it is, and not again for a second card', () => {
    const queries = (workouts: number) => {
      app.seed(
        makeHistory(
          Array.from({ length: workouts }, () =>
            bench('2025-12-01', [
              [100, 5],
              [90, 8],
            ]),
          ),
        ),
      );
      expect(readingHistory(() => add(OWN.id))).toHaveLength(1);
      const first = asked.length;
      expect(readingHistory(() => add(OWN.id))).toEqual([]);
      return { first, second: asked.length };
    };
    const short = queries(1);
    expect(short.second).toBe(short.first - 1);
    expect(queries(500)).toEqual(short);
  });

  it('is not read for an exercise that is only being created', () => {
    const form = makeExerciseForm({ id: testUuid(310), name: 'Жим в Смите' });
    const reads = readingHistory(() => {
      act(() => {
        expect(hook.current?.create(form)).toBe(true);
      });
    });
    expect(reads).toEqual([]);
  });

  it('is asked of no exercise the screen does not know: that is said, and nothing is written', () => {
    app.seed(makeHistory([{ cards: [{ key: SQUAT.slug, sets: [{ weight: 120, reps: 3 }] }] }]));
    // The database has the catalog, the screen does not.
    shownCatalogStore.setState({ catalog: [] });
    expect(add(SQUAT.slug)).toBe(false);
    expect(
      app.rows(WorkoutExercises).filter(({ workoutId }) => workoutId === TEST_ID.Workout),
    ).toEqual([]);
    expect(app.reported).toEqual(['local_apply']);
    expect(find(TOAST_TEST_ID)).not.toBeNull();
  });

  it('that cannot be read stops the exercise, and that is said; the next tap reads it', () => {
    app.seed(makeHistory([bench('2025-12-01', [[100, 5]])]));
    disk.failOnce('JOIN');
    expect(add(OWN.id)).toBe(false);
    expect(
      app.rows(WorkoutExercises).filter(({ workoutId }) => workoutId === TEST_ID.Workout),
    ).toEqual([]);
    expect(app.reported).toEqual(['local_apply']);
    expect(find(TOAST_TEST_ID)).not.toBeNull();
    expect(add(OWN.id)).toBe(true);
    expect(cardAt(0)).toEqual(['100×5']);
  });
});
