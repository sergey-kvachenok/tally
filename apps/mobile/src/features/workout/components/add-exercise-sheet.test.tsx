import { COMMAND_KIND } from '@tally/shared/commands';
import {
  EXERCISE_TYPE,
  MUSCLE_GROUP,
  TABLE_NAME,
  WEIGHT_UNIT,
  WORKOUT_TEST_ID,
} from '@tally/shared/model';
import {
  DEADLIFT,
  makeArchivedExercise,
  makeCatalog,
  makeExercise,
  makeExerciseForm,
  makeExerciseSet,
  makeSettings,
  makeWorkout,
  PLANK,
  SQUAT,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { WorkoutScreen } from './workout-screen';

// The sheet «Добавить упражнение» (requirements 5.5), over the real dispatcher and SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { AddSheet, AddSearch, Create, FoldAll, NothingFound, offered, group } = WORKOUT_TEST_ID;
const PAUSED = makeExercise({
  id: testUuid(301),
  name: 'Приседания с паузой',
  muscleGroup: MUSCLE_GROUP.Quads,
  weightUnit: WEIGHT_UNIT.Kg,
});
const HANG = makeExercise({
  id: testUuid(302),
  name: 'Вис',
  type: EXERCISE_TYPE.Time,
  muscleGroup: MUSCLE_GROUP.Quads,
});
const ARCHIVED = { ...SQUAT, slug: 'front-squat' };

let app: AppHarness;
let m: Mounted;
const { find, byTestId, all, tap, tapTwice, typeIn } = gesturesOn(() => document.body);
const OFFERED = offered('');
const GROUPS = group('');
const shownIds = () => all(OFFERED).map(({ dataset }) => dataset.testid?.slice(OFFERED.length));

beforeEach(() => {
  restartIds();
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT, PLANK, ARCHIVED));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Workouts]: [makeWorkout()],
    [TABLE_NAME.Exercises]: [PAUSED, HANG],
    [TABLE_NAME.ExerciseSets]: [
      makeExerciseSet({ exerciseId: PAUSED.id, weight: 60, weightUnit: WEIGHT_UNIT.Kg, reps: 5 }),
      makeExerciseSet({ id: testUuid(303), exerciseId: HANG.id, timeSec: 60 }),
    ],
    [TABLE_NAME.ArchivedExercises]: [makeArchivedExercise({ exerciseSlug: ARCHIVED.slug })],
  });
  m = mountWithToasts(<WorkoutScreen />);
  tap(WORKOUT_TEST_ID.Add);
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.push).mockReset();
});

it('lists the groups that have something to add, folded, without what is timed or in the archive', () => {
  // «Планка» is the only one of its group, and it is done for a time.
  expect(all(GROUPS).map((element) => element.getAttribute('aria-label'))).toEqual([
    'Квадрицепс, 2 упражнения',
    'Бицепс бедра, 1 упражнение',
  ]);
  expect(shownIds()).toEqual([]);
  tap(group(MUSCLE_GROUP.Quads));
  expect(shownIds()).toEqual([SQUAT.slug, PAUSED.id]);
  tap(group(MUSCLE_GROUP.Quads));
  expect(shownIds()).toEqual([]);
});

it('«Развернуть все» unfolds every group, and then folds them', () => {
  expect(byTestId(FoldAll).textContent).toBe('Развернуть все');
  tap(FoldAll);
  expect(shownIds()).toEqual([SQUAT.slug, PAUSED.id, DEADLIFT.slug]);
  expect(byTestId(FoldAll).textContent).toBe('Свернуть все');
  tap(FoldAll);
  expect(shownIds()).toEqual([]);
});

it('a search shows what it found, whatever is folded, and never what cannot be added', () => {
  typeIn(AddSearch, 'присед');
  expect(shownIds()).toEqual([SQUAT.slug, PAUSED.id]);
  expect(find(FoldAll)).toBeNull();
  typeIn(AddSearch, 'приседания с паузой');
  expect(shownIds()).toEqual([PAUSED.id]);
  typeIn(AddSearch, 'планка');
  expect(shownIds()).toEqual([]);
  expect(byTestId(NothingFound).textContent).not.toBe('');
});

it('an exercise with exactly the typed name comes first, and its group on top', () => {
  const PULL = makeExercise({
    id: testUuid(304),
    name: 'Тяга',
    muscleGroup: MUSCLE_GROUP.Calves,
  });
  act(() => {
    app.seed({
      [TABLE_NAME.Exercises]: [PULL],
      [TABLE_NAME.ExerciseSets]: [makeExerciseSet({ id: testUuid(305), exerciseId: PULL.id })],
    });
  });
  typeIn(AddSearch, 'тяг');
  expect(shownIds()).toEqual([DEADLIFT.slug, PULL.id]);
  typeIn(AddSearch, 'тяга');
  expect(shownIds()).toEqual([PULL.id, DEADLIFT.slug]);
});

it('«Создать «…»» stands under a typed text, found or not, and opens the form with it once', () => {
  expect(find(Create)).toBeNull();
  typeIn(AddSearch, '   ');
  expect(find(Create)).toBeNull();
  typeIn(AddSearch, 'присед');
  expect(shownIds()).toHaveLength(2);
  expect(byTestId(Create).textContent).toBe('Создать «присед»');
  typeIn(AddSearch, ' жим 50% & «2» ');
  expect(find(NothingFound)).not.toBeNull();
  expect(byTestId(Create).getAttribute('aria-label')).toBe('Создать «жим 50% & «2»»');
  tapTwice(Create);
  expect(find(AddSheet)).toBeNull();
  expect(router.push).toHaveBeenCalledOnce();
  const [href] = vi.mocked(router.push).mock.lastCall ?? [];
  const { pathname, searchParams } = new URL(href as string, 'http://x');
  expect(pathname).toBe('/workout/new-exercise');
  expect(Object.fromEntries(searchParams)).toEqual({
    workoutId: TEST_ID.Workout,
    name: 'жим 50% & «2»',
  });
  expect(app.rows(TABLE_NAME.WorkoutExercises)).toEqual([]);
});

it('a tap puts the exercise into the workout once, closes the sheet and opens it', () => {
  tap(FoldAll);
  tapTwice(offered(PAUSED.id));
  expect(find(AddSheet)).toBeNull();
  expect(app.rows(TABLE_NAME.WorkoutExercises)).toMatchObject([
    { workoutId: TEST_ID.Workout, exerciseId: PAUSED.id, exerciseSlug: null, position: 0 },
  ]);
  expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: 60, reps: 5, doneAt: null }]);
  const card = byTestId(WORKOUT_TEST_ID.card(0));
  expect(card.contains(byTestId(WORKOUT_TEST_ID.Set))).toBe(true);
  expect(card.textContent).toContain('Приседания с паузой');
  expect(byTestId(TOAST_TEST_ID).textContent).toContain('Добавлено: Приседания с паузой');
});

it('an exercise of the catalog nobody set starts with one empty set', () => {
  tap(FoldAll);
  tap(offered(DEADLIFT.slug));
  expect(app.rows(TABLE_NAME.WorkoutExercises)).toMatchObject([
    { exerciseSlug: DEADLIFT.slug, exerciseId: null },
  ]);
  expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: null, reps: null }]);
});

it('the card keeps its unit and its step when the exercise changes in the library', () => {
  tap(FoldAll);
  tap(offered(PAUSED.id));
  act(() => {
    app.dispatch({
      kind: COMMAND_KIND.SaveExercise,
      payload: makeExerciseForm({
        id: PAUSED.id,
        name: PAUSED.name,
        muscleGroup: MUSCLE_GROUP.Quads,
        weightUnit: WEIGHT_UNIT.Lb,
        weightStep: 1,
        weightStepUnit: WEIGHT_UNIT.Lb,
      }),
    });
  });
  expect(app.rows(TABLE_NAME.Exercises)).toContainEqual(
    expect.objectContaining({ id: PAUSED.id, weightUnit: 'lb', weightStep: 1 }),
  );
  tap(PART_TEST_ID.more(`${WORKOUT_TEST_ID.Set}-weight`));
  expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: 62.5, reps: 5 }]);
  expect(byTestId(WORKOUT_TEST_ID.Set).textContent).toContain('Вес,\u00A0кг');
});
