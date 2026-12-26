import { TABLE_NAME, WORKOUT_TEST_ID } from '@tally/shared/model';
import { DEADLIFT, makeCatalog, makeSettings, makeWorkout, SQUAT } from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PART_TEST_ID } from '@/components/ui';
import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { RevealContext } from '@/components/ui/use-reveal';
import { countingDb } from '@/lib/db/testing/counting-db';
import { appStore } from '@/lib/store/app-store';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn, labelOf } from '@/testing/screen-gestures';
import { seedCard, setId } from '@/testing/workout-cards';

import { forgetWorkoutUi } from '../hooks/workout-ui-store';
import { WorkoutFeed } from './workout-feed';
import { WorkoutScreen } from './workout-screen';

// The sets of the open exercise as a stack and spread out (requirements 5.2).

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { card, Set: SET, Complete, Line, PagesBefore, Rows } = WORKOUT_TEST_ID;
const LINE = PART_TEST_ID.toggle(Line);
const BEFORE = PART_TEST_ID.toggle(PagesBefore);
const FOLD = PART_TEST_ID.toggle(Rows);
const REPS = `${SET}-reps`;
const row = (index: number) => PART_TEST_ID.row(Rows, index);
const WORKOUT = makeWorkout();
const EIGHTS = Array.from({ length: 5 }, () => [80, 8] as const);

let db: ReturnType<typeof countingDb>;
let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, tapTwice, typeIn } = gesturesOn(() => m.container);
const open = () => {
  m = mount(<WorkoutScreen />);
};
/** Longer than two taps that are one. */
const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const tapSlowly = (id: string) => {
  tap(id);
  later();
};
const isSpread = () => find(Rows) !== null;
/** The open set, by the number it shows. */
const openSet = () => /Подход (\d+)/.exec(byTestId(SET).textContent)?.[1];
const dots = () =>
  byTestId(card(0)).querySelector('[aria-label*="подход"]')?.getAttribute('aria-label');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  forgetWorkoutUi();
  db = countingDb(openSettingsDb());
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT), db);
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Workouts]: [WORKOUT],
  });
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.useRealTimers();
});

it.each([
  ['the edges over the open set', BEFORE],
  ['the line of the sets', LINE],
])('a tap on %s spreads the sets out, and «Свернуть» stacks them again', (_, id) => {
  seedCard(app, 0, SQUAT.slug, EIGHTS, [0, 1]);
  open();
  expect(byTestId(id).getAttribute('aria-expanded')).toBe('false');
  expect(labelOf(byTestId(LINE))).toBe(
    'Все подходы: Подход 1, сделан: 80×8; Подход 2, сделан: 80×8; Подход 3: 80×8; Подход 4: 80×8; Подход 5: 80×8',
  );
  tapSlowly(id);
  expect(find(id)).toBeNull();
  expect(byTestId(Rows).textContent).toMatch(/^#кгповт/);
  expect([0, 1, 3, 4].map((index) => labelOf(byTestId(row(index))))).toEqual([
    'Подход 1, сделан: Вес, кг 80; Повторы 8',
    'Подход 2, сделан: Вес, кг 80; Повторы 8',
    'Подход 4: Вес, кг 80; Повторы 8',
    'Подход 5: Вес, кг 80; Повторы 8',
  ]);
  // The open set stands in its place, between its neighbours.
  expect(byTestId(row(1)).nextElementSibling?.contains(byTestId(SET))).toBe(true);
  expect(openSet()).toBe('3');
  expect(byTestId(FOLD).getAttribute('aria-expanded')).toBe('true');
  tapSlowly(FOLD);
  expect(isSpread()).toBe(false);
  expect(openSet()).toBe('3');
});

it('a tap on a set that is not done makes it the top page; a done one is no button', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS, [0]);
  open();
  tapSlowly(LINE);
  expect(byTestId(row(0)).getAttribute('role')).not.toBe('button');
  tapSlowly(row(0));
  expect([isSpread(), openSet()]).toEqual([true, '2']);
  tapSlowly(row(3));
  expect([isSpread(), openSet()]).toEqual([false, '4']);
});

it('any set may be done in any order: the dots fill from the left, and «Готово» stacks again', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  open();
  tapSlowly(LINE);
  tapSlowly(row(4));
  tapSlowly(LINE);
  tapSlowly(Complete);
  expect(app.rows(TABLE_NAME.WorkoutSets).filter(({ doneAt }) => doneAt !== null)).toMatchObject([
    { id: setId(0, 4) },
  ]);
  expect(dots()).toBe('сделан 1 из 5 подходов');
  expect([isSpread(), openSet()]).toEqual([false, '1']);
});

it('with every set done the sets are spread, and there is nothing to stack them under', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS, [0, 1, 2, 3]);
  open();
  tapSlowly(LINE);
  tapSlowly(Complete);
  expect(byTestId(Rows).querySelectorAll('[aria-label*="сделан"]')).toHaveLength(5);
  for (const id of [SET, FOLD, LINE, BEFORE]) expect(find(id)).toBeNull();
});

it('a second fast tap is not for what comes under the finger', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  open();
  tap(LINE);
  tapTwice(row(2));
  expect([isSpread(), openSet()]).toEqual([true, '1']);
});

it('what is typed is taken before the page changes, and a refused text keeps the page', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  open();
  const reps = () => app.rows(TABLE_NAME.WorkoutSets).map((set) => set.reps);
  typeIn(`${REPS}-field`, '1,5');
  tapSlowly(LINE);
  expect(isSpread()).toBe(false);
  typeIn(`${REPS}-field`, '12');
  tapSlowly(LINE);
  expect(isSpread()).toBe(true);
  typeIn(`${REPS}-field`, '1,5');
  tapSlowly(row(2));
  expect([isSpread(), openSet()]).toEqual([true, '1']);
  typeIn(`${REPS}-field`, '1,5');
  tapSlowly(FOLD);
  expect(isSpread()).toBe(true);
  typeIn(`${REPS}-field`, '10');
  tapSlowly(row(2));
  expect(openSet()).toBe('3');
  expect(reps()).toEqual([10, 8, 8, 8, 8]);
});

it('each exercise keeps its open set and its stack, until the app starts again', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  seedCard(app, 1, DEADLIFT.slug, EIGHTS);
  open();
  tapSlowly(LINE);
  tapSlowly(row(3));
  tapSlowly(LINE);
  tapSlowly(card(1));
  expect([isSpread(), openSet()]).toEqual([false, '1']);
  // A set done there does not move the one this exercise stands at.
  tapSlowly(Complete);
  tapSlowly(card(0));
  expect([isSpread(), openSet()]).toEqual([true, '4']);
  m.unmount();
  open();
  expect([isSpread(), openSet()]).toEqual([true, '4']);
  m.unmount();
  forgetWorkoutUi();
  open();
  expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
  expect([isSpread(), openSet()]).toEqual([false, '2']);
});

it('an exercise that was left stands at its set even when the turn had led to it', () => {
  // The third set was done last, so the first exercise stands at the fourth; the second one waits.
  seedCard(app, 0, SQUAT.slug, EIGHTS, [0, 2]);
  seedCard(app, 1, DEADLIFT.slug, EIGHTS);
  open();
  expect(openSet()).toBe('4');
  tapSlowly(card(1));
  tapSlowly(Complete);
  tapSlowly(card(0));
  expect(openSet()).toBe('4');
});

it('the turn that comes to an exercise opens its set, not the one the user looked at', () => {
  seedCard(app, 0, SQUAT.slug, [[80, 8]]);
  seedCard(app, 1, DEADLIFT.slug, EIGHTS);
  open();
  tapSlowly(card(1));
  tapSlowly(LINE);
  tapSlowly(row(3));
  tapSlowly(card(0));
  tapSlowly(Complete);
  expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
  expect(openSet()).toBe('1');
});

it('the open set is brought into view when the pages move it, and not when a number changes', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  const reveal = vi.fn();
  m = mount(
    <RevealContext value={reveal}>
      <WorkoutFeed workoutId={WORKOUT.id} onAdd={() => undefined} />
    </RevealContext>,
  );
  tapSlowly(PART_TEST_ID.more(REPS));
  expect(reveal).not.toHaveBeenCalled();
  [LINE, FOLD, LINE, row(4)].forEach((id, taps) => {
    tapSlowly(id);
    expect(reveal).toHaveBeenCalledTimes(taps + 1);
  });
});

it('spreading and choosing read and write nothing, and render neither the other cards nor the clock', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  seedCard(app, 1, DEADLIFT.slug, EIGHTS);
  open();
  const { statements } = db;
  const before = statements();
  const rendersOf = (id: string) => {
    m.reset();
    tap(id);
    const renders = [...m.renders];
    later();
    return renders;
  };
  expect(rendersOf(LINE)).toEqual([['SetRow', 4]]);
  expect(rendersOf(row(2))).toEqual([]);
  expect(rendersOf(LINE)).toEqual([['SetRow', 4]]);
  expect(rendersOf(FOLD)).toEqual([]);
  expect(statements()).toBe(before);
});

it('a number changed among the spread sets renders its card, and none of the other rows', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  seedCard(app, 1, DEADLIFT.slug, EIGHTS);
  open();
  tapSlowly(LINE);
  m.reset();
  tap(PART_TEST_ID.more(REPS));
  expect([...m.renders]).toEqual([['WorkoutCard', 1]]);
});

it('spread and left, the screen leaves no subscription behind', () => {
  seedCard(app, 0, SQUAT.slug, EIGHTS);
  const alive = appStore.listenerCount();
  open();
  tapSlowly(LINE);
  expect(appStore.listenerCount()).toBeGreaterThan(alive);
  m.unmount();
  expect(appStore.listenerCount()).toBe(alive);
});
