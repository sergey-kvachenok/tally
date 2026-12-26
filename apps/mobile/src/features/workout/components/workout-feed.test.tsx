import { TABLE_NAME, WORKOUT_TEST_ID } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  PLANK,
  SQUAT,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { act } from 'react';
import { Dimensions } from 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { openCard } from '../hooks/workout-ui-store';
import { WorkoutFeed } from './workout-feed';

// What the look of a workout says of it (requirements 5.2): the dots, the sheets of the stack and the
// lines between the closed exercises.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { card, Begun, PagesBefore, PagesAfter } = WORKOUT_TEST_ID;
const WORKOUT = makeWorkout();

let app: AppHarness;
let m: Mounted;
const { byTestId } = gesturesOn(() => m.container);

/** A card with five sets, those at the places `done` done. */
const seedCard = (place: number, exerciseSlug: string, done: readonly number[]) => {
  const id = testUuid(700 + place * 10);
  app.seed({
    [TABLE_NAME.WorkoutExercises]: [
      makeWorkoutExercise({ id, position: place, exerciseSlug, exerciseId: null }),
    ],
    [TABLE_NAME.WorkoutSets]: [0, 1, 2, 3, 4].map((position) =>
      makeWorkoutSet({
        id: testUuid(701 + place * 10 + position),
        workoutExerciseId: id,
        position,
        weight: 80,
        reps: 8,
        doneAt: done.includes(position) ? TEST_NOW : null,
      }),
    ),
  });
  return id;
};
const open = (id: string) => {
  act(() => {
    openCard(id);
  });
};

beforeEach(() => {
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT, PLANK));
  app.seed({ [TABLE_NAME.UserSettings]: [makeSettings()], [TABLE_NAME.Workouts]: [WORKOUT] });
});
afterEach(() => {
  m.unmount();
  app.stop();
  openCard('');
  vi.restoreAllMocks();
});

it('the dots count the done sets from the left; the sheets show which sets are done', () => {
  openCard(seedCard(0, SQUAT.slug, [0, 4]));
  m = mount(<WorkoutFeed workoutId={WORKOUT.id} onAdd={() => undefined} />);
  const groundsOf = (element: Element | null) =>
    Array.from(element?.children ?? [], (child) => (child as HTMLElement).style.backgroundColor);
  const dots = groundsOf(byTestId(card(0)).querySelector('[aria-label="сделано 2 из 5 подходов"]'));
  const [lime] = dots;
  expect(lime).not.toBe('');
  expect(dots).toEqual([lime, lime, '', '', '']);
  // The second set is open: the first one is over it, and under it the third, the fourth and the fifth.
  expect(groundsOf(byTestId(PagesBefore))).toEqual([lime]);
  expect(groundsOf(byTestId(PagesAfter)).map((ground) => ground === lime)).toEqual([
    false,
    false,
    true,
  ]);
});

it('a line stands between two closed exercises that are neighbours, and none beside the open one', () => {
  const [first, second, third] = [SQUAT, DEADLIFT, PLANK].map(({ slug }, place) =>
    seedCard(place, slug, []),
  );
  m = mount(<WorkoutFeed workoutId={WORKOUT.id} onAdd={() => undefined} />);
  /** Whether something stands between each card and the next one. */
  const lines = () =>
    [0, 1].map((place) => byTestId(card(place)).nextElementSibling !== byTestId(card(place + 1)));
  open(first ?? '');
  expect(lines()).toEqual([false, true]);
  open(second ?? '');
  expect(lines()).toEqual([false, false]);
  open(third ?? '');
  expect(lines()).toEqual([true, false]);
});

it.each([
  ['beside its text', 1, /^[1-9]\d*px$/],
  ['under the whole of it with a font of 200%', 2, /^$/],
])('the button of the reminder stands %s', (_, fontScale, least) => {
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 411, height: 800, scale: 2, fontScale });
  seedCard(0, SQUAT.slug, [0]);
  openCard(seedCard(1, DEADLIFT.slug, []));
  m = mount(<WorkoutFeed workoutId={WORKOUT.id} onAdd={() => undefined} />);
  const [text] = byTestId(Begun).children;
  expect(text?.textContent).toContain('сделан 1 из 5 подходов');
  expect((text as HTMLElement).style.flexBasis).toMatch(least);
});
