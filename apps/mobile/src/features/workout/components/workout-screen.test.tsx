import { COMMAND_KIND } from '@tally/shared/commands';
import {
  catalogRowsOf,
  DISTANCE_UNIT,
  EXERCISE_TYPE,
  TABLE_NAME,
  WORKOUT_TEST_ID,
} from '@tally/shared/model';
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
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { catalogOf } from '@/lib/db/catalog-view';
import { failingDb } from '@/lib/db/testing/failing-db';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { showCatalog, shownCatalogStore } from '@/lib/store/shown-catalog-store';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn, labelOf } from '@/testing/screen-gestures';

import { openCard } from '../hooks/workout-ui-store';
import { WorkoutScreen } from './workout-screen';

// The running workout (requirements 5.2), over the real dispatcher and SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { Set: SET, Complete, Begun, OpenBegun, Line, PagesBefore, PagesAfter } = WORKOUT_TEST_ID;
const { card } = WORKOUT_TEST_ID;
const WEIGHT = `${SET}-weight`;
const REPS = `${SET}-reps`;

let db: ReturnType<typeof failingDb>;
let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, tapTwice, typeIn } = gesturesOn(() => document.body);
const open = () => {
  m = mountWithToasts(<WorkoutScreen />);
};
/** Longer than two taps that are one, tapped twice. */
const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const complete = () => {
  tap(Complete);
  later();
};

type SetRow = readonly [weight: number | null, reps: number | null];
/** A card of the catalog's exercise with these sets, the first `done` of them done. */
const seedCard = (place: number, exerciseSlug: string, sets: readonly SetRow[], done = 0) => {
  const id = testUuid(700 + place * 10);
  app.seed({
    [TABLE_NAME.WorkoutExercises]: [
      makeWorkoutExercise({ id, position: place, exerciseSlug, exerciseId: null }),
    ],
    [TABLE_NAME.WorkoutSets]: sets.map(([weight, reps], position) =>
      makeWorkoutSet({
        id: testUuid(701 + place * 10 + position),
        workoutExerciseId: id,
        position,
        weight,
        reps,
        doneAt: position < done ? TEST_NOW : null,
      }),
    ),
  });
};
const isInactive = () => byTestId(Complete).getAttribute('aria-disabled') === 'true';
const doneSets = () =>
  app
    .rows(TABLE_NAME.WorkoutSets)
    .filter(({ doneAt }) => doneAt !== null)
    .map(({ id }) => id)
    .sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  restartIds();
  openCard('');
  db = failingDb(openSettingsDb());
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT, PLANK), db);
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings({ distanceUnit: DISTANCE_UNIT.Km })],
    [TABLE_NAME.Workouts]: [makeWorkout()],
  });
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.useRealTimers();
});

describe('the open exercise', () => {
  it('a workout without exercises asks for the first one', () => {
    open();
    expect(byTestId(WORKOUT_TEST_ID.Empty).textContent).toBe('Добавьте первое упражнение.');
    expect(find(card(0))).toBeNull();
  });

  it('shows the set whose turn it is, the edges of the others and all of them in a line', () => {
    seedCard(
      0,
      SQUAT.slug,
      [
        [80, 8],
        [80, 7],
        [null, 6],
      ],
      1,
    );
    open();
    expect(byTestId(SET).textContent).toContain('Подход 2');
    expect(byTestId(PagesBefore).children).toHaveLength(1);
    expect(byTestId(PagesAfter).children).toHaveLength(1);
    expect(byTestId(Line).textContent).toBe('80×8 · 80×7 · —×6');
  });

  it('the edges are at most three a side', () => {
    seedCard(
      0,
      SQUAT.slug,
      Array.from({ length: 9 }, () => [80, 8] as const),
      4,
    );
    open();
    expect(byTestId(PagesBefore).children).toHaveLength(3);
    expect(byTestId(PagesAfter).children).toHaveLength(3);
  });

  it('a set alone has no line and no edges', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    open();
    for (const id of [Line, PagesBefore, PagesAfter]) expect(find(id)).toBeNull();
  });
});

describe('«Готово»', () => {
  it('tapped twice does one set, and the next one opens', () => {
    seedCard(0, SQUAT.slug, [
      [80, 8],
      [85, 6],
      [90, 4],
    ]);
    open();
    tapTwice(Complete);
    expect(doneSets()).toEqual([testUuid(701)]);
    expect(byTestId(SET).textContent).toContain('Подход 2');
    // The second of two fast taps comes when the next set is already there.
    tap(Complete);
    expect(doneSets()).toEqual([testUuid(701)]);
    later();
    complete();
    expect(doneSets()).toEqual([testUuid(701), testUuid(702)]);
  });

  it('goes from the last set of an exercise to the next exercise, and a finished one is muted', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    seedCard(1, DEADLIFT.slug, [[100, 5]]);
    open();
    expect(labelOf(byTestId(card(1)))).toBe('Становая тяга, сделано 0 из 1 подхода');
    complete();
    expect(labelOf(byTestId(card(0)))).toBe('Присед, сделан 1 из 1 подхода');
    expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
    complete();
    // The workout is done: the last exercise stays open with what was done in it.
    expect(find(SET)).toBeNull();
    expect(byTestId(card(1)).contains(byTestId(Line))).toBe(true);
    expect(byTestId(Line).textContent).toBe('100×5');
  });

  it('waits for every number, and takes the one that is still being typed', () => {
    seedCard(0, SQUAT.slug, [
      [null, 8],
      [null, 8],
    ]);
    open();
    expect(isInactive()).toBe(true);
    typeIn(`${WEIGHT}-field`, 'x');
    expect(isInactive()).toBe(true);
    typeIn(`${WEIGHT}-field`, '82,5');
    expect(isInactive()).toBe(false);
    typeIn(`${WEIGHT}-field`, '');
    expect(isInactive()).toBe(true);
    typeIn(`${WEIGHT}-field`, '82,5');
    // Until «Готово» the sets after it are empty.
    expect(byTestId(Line).textContent).toBe('—×8 · —×8');
    complete();
    expect(doneSets()).toEqual([testUuid(701)]);
    expect(byTestId(Line).textContent).toBe('82,5×8 · 82,5×8');
  });

  it('fills the sets after it with the number it was done with, however many taps made it', () => {
    seedCard(0, SQUAT.slug, [
      [80, null],
      [80, null],
    ]);
    open();
    for (let taps = 0; taps < 3; taps += 1) tap(PART_TEST_ID.more(REPS));
    const reps = () => app.rows(TABLE_NAME.WorkoutSets).map((set) => set.reps);
    expect(reps()).toEqual([3, null]);
    complete();
    expect(reps()).toEqual([3, 3]);
  });

  it('goes on in its exercise with a set that was passed by, after a start of the app too', () => {
    seedCard(
      0,
      SQUAT.slug,
      Array.from({ length: 5 }, () => [80, 8] as const),
      1,
    );
    seedCard(1, DEADLIFT.slug, [[100, 5]]);
    app.dispatch({
      kind: COMMAND_KIND.CompleteWorkoutSet,
      payload: { id: testUuid(705), doneAt: testIsoAt(1) },
    });
    const isAtSet = (number: number) =>
      byTestId(card(0)).contains(byTestId(SET)) &&
      byTestId(SET).textContent.includes(`Подход ${String(number)}`);
    open();
    expect(isAtSet(2)).toBe(true);
    complete();
    expect(isAtSet(3)).toBe(true);
    m.unmount();
    openCard('');
    open();
    expect(isAtSet(3)).toBe(true);
  });

  it('goes on to an exercise that was begun at its first set not done, after a start too', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    seedCard(1, DEADLIFT.slug, [
      [100, 5],
      [100, 5],
      [100, 5],
    ]);
    app.dispatch({
      kind: COMMAND_KIND.CompleteWorkoutSet,
      payload: { id: testUuid(712), doneAt: testIsoAt(-60) },
    });
    openCard(testUuid(700));
    const isAtFirst = () =>
      byTestId(card(1)).contains(byTestId(SET)) && byTestId(SET).textContent.includes('Подход 1');
    open();
    complete();
    expect(isAtFirst()).toBe(true);
    m.unmount();
    openCard('');
    open();
    expect(isAtFirst()).toBe(true);
  });

  describe('of an exercise with the body’s own weight', () => {
    const seedPullUps = (...sets: readonly SetRow[]) => {
      seedCard(0, SQUAT.slug, sets);
      const [row] = app.rows(TABLE_NAME.WorkoutExercises);
      if (row === undefined) throw new Error('no card');
      app.seed({
        [TABLE_NAME.WorkoutExercises]: [{ ...row, type: EXERCISE_TYPE.Bodyweight }],
      });
    };
    const stored = () => app.rows(TABLE_NAME.WorkoutSets).map(({ weight, reps }) => [weight, reps]);

    it('needs no added weight: it is recorded as 0, and the next set stays empty', () => {
      seedPullUps([null, null], [null, 8]);
      open();
      expect(isInactive()).toBe(true);
      typeIn(`${REPS}-field`, '10');
      expect(isInactive()).toBe(false);
      complete();
      expect(stored()).toEqual([
        [0, 10],
        [null, 8],
      ]);
      expect(byTestId(Line).textContent).toBe('0×10 · —×8');
    });

    it('is done without the weight that was cleared, and not with a text that is no number', () => {
      seedPullUps([10, 8]);
      open();
      typeIn(`${WEIGHT}-field`, 'x');
      complete();
      expect(doneSets()).toEqual([]);
      expect(byTestId(TOAST_TEST_ID).textContent).not.toBe('');
      typeIn(`${WEIGHT}-field`, '');
      complete();
      expect(stored()).toEqual([[0, 8]]);
      expect(doneSets()).toEqual([testUuid(701)]);
    });
  });

  it('does nothing when the number typed before it could not be written', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    open();
    typeIn(`${WEIGHT}-field`, '82,5');
    db.failOnce(`INSERT INTO ${TABLE_NAME.WorkoutSets}`);
    complete();
    expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: 80, reps: 8, doneAt: null }]);
    expect(byTestId(TOAST_TEST_ID).textContent).not.toBe('');
    // The number typed again is a change again.
    typeIn(`${WEIGHT}-field`, '82,5');
    complete();
    expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: 82.5, reps: 8 }]);
    expect(doneSets()).toEqual([testUuid(701)]);
  });

  it.each(['', 'x'])('is active again once a step follows the typed «%s»', (text) => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    open();
    typeIn(`${WEIGHT}-field`, text);
    expect(isInactive()).toBe(true);
    tap(PART_TEST_ID.more(WEIGHT));
    expect(isInactive()).toBe(false);
    complete();
    expect(doneSets()).toEqual([testUuid(701)]);
  });

  it('of the last set leaves its exercise open, right after a start of the app and after the next', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    seedCard(1, DEADLIFT.slug, [[100, 5]], 1);
    open();
    complete();
    const isFirstOpen = () => labelOf(byTestId(card(0))) === null && find(SET) === null;
    expect(isFirstOpen()).toBe(true);
    expect(labelOf(byTestId(card(1)))).toBe('Становая тяга, сделан 1 из 1 подхода');
    m.unmount();
    openCard('');
    open();
    expect(isFirstOpen()).toBe(true);
  });

  it('a number is stepped in the units and by the step of the card', () => {
    seedCard(0, SQUAT.slug, [[80, 8]]);
    open();
    tap(PART_TEST_ID.more(REPS));
    expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([{ weight: 80, reps: 9 }]);
  });
});

it('an exercise that was retired from the catalog keeps its name', () => {
  showCatalog(
    shownCatalogStore,
    catalogOf(catalogRowsOf(makeCatalog(2, SQUAT, { ...DEADLIFT, isRetired: true }))),
  );
  seedCard(0, SQUAT.slug, [[80, 8]]);
  seedCard(1, DEADLIFT.slug, [[100, 5]]);
  open();
  expect(labelOf(byTestId(card(1)))).toBe('Становая тяга, сделано 0 из 1 подхода');
});

it('an exercise that went to the archive stays in the workout, with its name', () => {
  seedCard(0, SQUAT.slug, [[80, 8]]);
  open();
  act(() => {
    app.dispatch({
      kind: COMMAND_KIND.ArchiveCatalogExercise,
      payload: { id: testUuid(950), exerciseSlug: SQUAT.slug, editsId: testUuid(951) },
    });
  });
  expect(byTestId(card(0)).textContent).toContain('Присед');
  complete();
  expect(doneSets()).toEqual([testUuid(701)]);
});

describe('several exercises', () => {
  beforeEach(() => {
    seedCard(0, SQUAT.slug, [
      [80, 8],
      [80, 8],
    ]);
    seedCard(1, DEADLIFT.slug, [
      [100, 5],
      [100, 5],
    ]);
  });

  it('one is open; another one that is begun is reminded of, and its button opens it', () => {
    open();
    complete();
    expect(find(Begun)).toBeNull();
    tap(card(1));
    later();
    expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
    expect(byTestId(Begun).textContent).toBe('Присед · сделан 1 из 2 подходов.Открыть');
    tap(OpenBegun);
    later();
    expect(byTestId(card(0)).contains(byTestId(SET))).toBe(true);
    expect(byTestId(SET).textContent).toContain('Подход 2');
    expect(find(Begun)).toBeNull();
  });

  it('a workout opened again is at the set after the one done last', () => {
    open();
    tap(card(1));
    later();
    complete();
    m.unmount();
    // A start of the app knows only what is stored.
    openCard('');
    open();
    expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
    expect(byTestId(SET).textContent).toContain('Подход 2');
  });

  it('what is typed is taken before another exercise opens, and a refused text keeps this one', () => {
    open();
    typeIn(`${REPS}-field`, '1,5');
    tap(card(1));
    later();
    expect(byTestId(card(0)).contains(byTestId(SET))).toBe(true);
    typeIn(`${REPS}-field`, '12');
    tap(card(1));
    expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
    expect(labelOf(byTestId(card(0)))).toBe('Присед, сделано 0 из 2 подходов');
    expect(app.rows(TABLE_NAME.WorkoutSets)).toMatchObject([
      { weight: 80, reps: 12 },
      { weight: 80, reps: 8 },
      { weight: 100, reps: 5 },
      { weight: 100, reps: 5 },
    ]);
  });

  it('a number changed or a set done renders its card only; the clock renders none', () => {
    open();
    m.reset();
    tap(PART_TEST_ID.more(REPS));
    expect(m.renders.get('WorkoutCard')).toBe(1);
    expect(m.renders.get('WorkoutClock')).toBeUndefined();
    m.reset();
    tap(Complete);
    expect(m.renders.get('WorkoutCard')).toBe(1);
    expect(m.renders.get('WorkoutClock')).toBeUndefined();
  });
});

it('a tick of the clock renders the clock alone', () => {
  seedCard(0, SQUAT.slug, [[80, 8]]);
  open();
  m.reset();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect([...m.renders.keys()]).toEqual(['WorkoutClock']);
});
